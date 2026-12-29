// wavefront on T3 Code — workflow mẫu cho adapter `orchestrator: t3`.
//
// Bốn workflow: dispatch · classify · epic · task. Luật ở `../t3.md`, kiến trúc ở
// `../t3-runbook.md`. File này là MẪU cho máy CHƯA cài Wavefront; cách cài ở runbook §10.
// Máy đã có `~/.wavefront/` hoặc `~/.t3/workflows/wavefront.ts` thì KHÔNG chép: trùng tên với
// bản đầy đủ đang chạy nên sẽ đè mất nó. Ở đó dùng `wavefront t3 deploy`.
//
// TIỀN TỐ `wavefront-` LÀ BẮT BUỘC. Tên workflow dùng chung một không gian trên cả server,
// và `dispatch` · `task` · `epic` · `classify` · `daily` · `janitor` là những cái tên ai cũng
// đặt. Trùng tên → `defined twice`, và cái vỡ là bộ workflow của người khác.
//
// TRUNG TÍNH DỰ ÁN. Không có tên công ty, đường dẫn repo, model hay nhánh nào trong file này.
// Mọi thứ đó đến từ ba chỗ:
//   1. `.wavefront/config.yaml` của repo, đọc trên `origin/<ref>` (xem `readConfig`);
//   2. store của T3: `wavefront.repos`, `wavefront.dispatch.mode`, `wavefront.tracker_module`;
//   3. payload của run.
// Đổi model của một dự án = sửa ĐÚNG `.wavefront/config.yaml` của repo đó.
//
// ◐ CHƯA KIỂM: file này chưa chạy end-to-end trên một server T3 nào. Nó dựng từ `hala.ts`
// (bộ workflow đang chạy thật, cùng hình dạng, có tên công ty và client tracker riêng) bằng
// cách rút phần riêng ra sau hai cái seam: `wavefront.repos` và module tracker. Hai seam đó
// là phần MỚI, chưa có run thật nào đi qua.
//
// Globals do T3 cấp: T3, Effect, Schema, Option. Node built-in thì import như thường.
import * as fs from "node:fs"
import * as os from "node:os"
import { execFileSync, spawn } from "node:child_process"

const HOME = os.homedir()
const T3BIN = `${HOME}/.local/bin/t3`
const STATE_DIR = `${HOME}/.t3/wavefront-state`
// Server T3 có thể khởi động với PATH của GUI: không có Homebrew, không có ~/.local/bin.
const ENV = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${HOME}/.local/bin:/usr/sbin:/sbin:${process.env.PATH ?? "/usr/bin:/bin"}` }

const MAX_REVIEW_ROUNDS = 3
const MAX_CI_FIXES = 2
const MAX_GATE_ROUNDS = 3
const MAX_PLAN_ROUNDS = 3
const MIN_FREE_PCT = 15
const DEFAULT_POOLS = { code: 5, review: 2 }

// ---------------------------------------------------------------------------------------
// seam 1 — bản đồ repo. KHÔNG hardcode: đặt một lần bằng
//   t3 workflow store set wavefront.repos '{"<scope>":{"path":"/abs/path","gh":"org/repo"}}'
// `<scope>` là giá trị nhãn phạm vi của repo đó (`tracker.scope` trong config — docs/PORTS.md §1.5).
// ---------------------------------------------------------------------------------------
const RepoMap = Schema.Record(Schema.String, Schema.Struct({ path: Schema.String, gh: Schema.String }))
// Mỗi cái là một HÀM trả về Effect, gọi bên trong một `T3.step` — không dựng Effect ở module
// scope. Bộ workflow thật cũng chỉ gọi `T3.store.entry` trong thân một step.
const repoMap = () => T3.store.entry("wavefront.repos", RepoMap).get.pipe(
  Effect.map((o: any) => (o._tag === "Some" ? (o.value as Record<string, { path: string; gh: string }>) : {})),
)
const dispatchMode = () => T3.store.entry("wavefront.dispatch.mode", Schema.String).get.pipe(
  Effect.map((o: any) => (o._tag === "Some" ? String(o.value) : "dry")),
)

// ---------------------------------------------------------------------------------------
// seam 2 — tracker. ◐ CHƯA KIỂM: `T3.issues.*` cần tracker nối trong T3 và chưa kiểm được,
// nên workflow này KHÔNG dùng nó. Thay vào đó nó nạp một module ESM của dự án, mặc định
// `~/.t3/workflows/wavefront-tracker.mjs` (đổi bằng store `wavefront.tracker_module`).
//
// Module đó phải export đúng bảy hàm, và mọi hàm trả/nhận **work-item envelope** của
// `schemas/work-item.schema.json` — không phải hình dạng riêng của tracker nào:
//   list(states: string[]): Promise<Item[]>
//   get(id: string): Promise<Item>
//   setState(id: string, state: string): Promise<void>      // state chuẩn: todo|in_progress|review|done
//   comment(id: string, body: string): Promise<void>
//   setGate(id: string, gate: string): Promise<void>        // gate: agent-ready|needs-human|...
//   create(input: { title, spec_markdown, state, gate, tier, scope, type, parent }): Promise<Item>
//   block(blockerId: string, blockedId: string): Promise<void>
// Viết nó theo `adapters/tracker-<tên>.md` của dự án. Không có module → mọi bước đọc
// tracker fail với lý do rõ ràng, chứ không chạy tiếp trên dữ liệu rỗng.
// ---------------------------------------------------------------------------------------
// Đúng `schemas/work-item.schema.json`. Hai chỗ dễ sai nhất:
//   `blocked_by` là mảng **id**, và adapter CHỈ liệt kê blocker chưa xong — nên không có
//   trạng thái nào để lọc ở đây, có phần tử là còn bị chặn.
//   `tier` là enum BẮT BUỘC, không bao giờ rỗng: "thiếu nhãn level" không nhìn thấy được qua
//   envelope, đó là việc của adapter tracker (`tier_map`).
type Item = {
  id: string
  url?: string
  tier: "epic" | "phase" | "task"
  title: string
  spec_markdown?: string | null
  state: string
  gate: string
  kind?: string
  type?: string | null
  scope?: string[]
  area?: string[]
  acceptance?: string[]
  priority?: number | null
  rework?: boolean
  blocked_by?: string[]
  last_comment?: string | null
  parent?: string | null
}
type Tracker = {
  list: (states: string[]) => Promise<Item[]>
  get: (id: string) => Promise<Item>
  setState: (id: string, state: string) => Promise<void>
  comment: (id: string, body: string) => Promise<void>
  setGate: (id: string, gate: string) => Promise<void>
  create: (i: Record<string, unknown>) => Promise<Item>
  block: (a: string, b: string) => Promise<void>
}
let trackerCache: Tracker | null = null
// seam 3 (tuỳ chọn) — spec lint của plugin. Không khai, hoặc file không có, thì bỏ qua bước
// lint: `dispatch` khi đó KHÔNG có lý do bỏ qua "lint", và plan không bị chặn vì spec.
//   t3 workflow store set wavefront.spec_lint '"/abs/path/scripts/spec-lint.mjs"'
const specLintPath = () => T3.store.entry("wavefront.spec_lint", Schema.String).get.pipe(
  Effect.map((o: any) => (o._tag === "Some" ? String(o.value) : "")),
)
const trackerModulePath = () => T3.store.entry("wavefront.tracker_module", Schema.String).get.pipe(
  Effect.map((o: any) => (o._tag === "Some" ? String(o.value) : `${HOME}/.t3/workflows/wavefront-tracker.mjs`)),
)
async function loadTracker(path: string): Promise<Tracker> {
  if (trackerCache) return trackerCache
  if (!fs.existsSync(path)) throw new Error(`thiếu module tracker ${path} — xem seam 2 trong wavefront.ts`)
  const m: any = await import(`file://${path}`)
  const need = ["list", "get", "setState", "comment", "setGate", "create", "block"]
  const miss = need.filter((k) => typeof m[k] !== "function")
  if (miss.length) throw new Error(`module tracker ${path} thiếu: ${miss.join(", ")}`)
  trackerCache = m as Tracker
  return trackerCache
}

// ---------------------------------------------------------------------------------------
// helper thuần — chỉ gọi BÊN TRONG một T3.step, không bao giờ ở thân workflow
// ---------------------------------------------------------------------------------------
const sh = (cmd: string, args: string[], cwd?: string) =>
  execFileSync(cmd, args, { cwd, env: ENV, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 }).trim()
const shOk = (cmd: string, args: string[], cwd?: string) => {
  try {
    return sh(cmd, args, cwd)
  } catch {
    return null
  }
}
const readJson = (file: string, fallback: any) => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"))
  } catch {
    return fallback
  }
}
const writeJson = (file: string, value: unknown) => {
  fs.mkdirSync(STATE_DIR, { recursive: true })
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 1))
  fs.renameSync(`${file}.tmp`, file)
}
// Nói vào một thread mà KHÔNG chờ nó. `T3.agent({thread})` sẽ chặn tới khi thread xong lượt
// → deadlock khi thread đó đang chờ chính workflow này (t3-runbook.md §7).
const notifyOps = (threadFile: string, text: string) => {
  try {
    const id = fs.readFileSync(threadFile, "utf8").trim()
    if (id) spawn(T3BIN, ["thread", "send", id, `[workflow] ${text}`], { detached: true, stdio: "ignore", env: ENV }).unref()
  } catch {}
}

// `.wavefront/config.yaml`, parse bằng python3 + PyYAML: runtime của workflow KHÔNG có parser
// YAML. Với `ref`: bản đã commit trên `origin/<ref>` (fetch trước), nên checkout cục bộ đang
// ở nhánh nào cũng không ảnh hưởng. Không có `ref`, hoặc origin không có file: bản checkout.
const readConfig = (repoPath: string, ref?: string): any => {
  let text: string | null = null
  if (ref) {
    shOk("git", ["fetch", "-q", "origin", ref], repoPath)
    text = shOk("git", ["show", `origin/${ref}:.wavefront/config.yaml`], repoPath)
  }
  if (text === null) text = fs.readFileSync(`${repoPath}/.wavefront/config.yaml`, "utf8")
  return JSON.parse(
    execFileSync("python3", ["-c", "import yaml,json,sys;print(json.dumps(yaml.safe_load(sys.stdin),default=str))"],
      { input: text, env: ENV, encoding: "utf8", timeout: 60_000 }),
  )
}
// Config trên origin/<nhánh tích hợp>, với nhánh lấy từ chính config của bản checkout.
const integrationConfig = (repoPath: string) => readConfig(repoPath, readConfig(repoPath)?.branches?.integration ?? "main")

// ---------------------------------------------------------------------------------------
// model: tier -> ModelSel. KHÔNG có bảng model mặc định trong file này.
// `model_tiers[<tier>]` nhận HAI dạng:
//   "slug"                              -> { instanceId: "claudeAgent", model: slug }   (dạng ao)
//   { provider, model, effort? }         -> dạng đầy đủ
//   null / bỏ trống / "<placeholder>"    -> undefined = KHÔNG truyền `model`, dùng mặc định của project
// Option của T3 là MỘT MẢNG { id, value }: claude dùng id `effort`, codex dùng `reasoningEffort`.
// ---------------------------------------------------------------------------------------
type ModelSel = { instanceId: string; model: string; options?: { id: string; value: string }[] }
const ModelSelS = Schema.Struct({
  instanceId: Schema.String,
  model: Schema.String,
  options: Schema.optional(Schema.Array(Schema.Struct({ id: Schema.String, value: Schema.String }))),
})
const str = (v: unknown): string | undefined => {
  if (typeof v !== "string") return undefined
  const s = v.trim()
  // `<slug>` còn trong template = chưa khai, không phải một model tên là "<slug>".
  return s === "" || s === "null" || s.startsWith("<") ? undefined : s
}
const modelOf = (entry: unknown): ModelSel | undefined => {
  const asString = str(entry)
  if (asString !== undefined) return { instanceId: "claudeAgent", model: asString }
  if (entry === null || typeof entry !== "object") return undefined
  const o = entry as Record<string, unknown>
  const model = str(o["model"])
  if (model === undefined) return undefined
  const provider = str(o["provider"]) ?? "claudeAgent"
  const effort = str(o["effort"])
  return {
    instanceId: provider,
    model,
    ...(effort === undefined ? {} : { options: [{ id: provider === "codex" ? "reasoningEffort" : "effort", value: effort }] }),
  }
}
const tierModel = (cfg: any, tier: string) => modelOf(cfg?.orchestrator?.model_tiers?.[tier])
const reviewerModel = (cfg: any, tier: string) => modelOf(cfg?.orchestrator?.reviewer?.[tier])
// `classify_model` / `pr_writer_model` khai bằng TÊN TIER, tra lại qua model_tiers.
const namedModel = (cfg: any, key: string, fallbackTier: string) =>
  tierModel(cfg, str(cfg?.orchestrator?.t3?.[key]) ?? fallbackTier)
// `model: undefined` phải BỎ HẲN khỏi options của T3.agent, không truyền undefined.
const withModel = (m: ModelSel | undefined) => (m === undefined ? {} : { model: m })

const poolLimits = (cfg: any) => ({
  code: Number(cfg?.orchestrator?.t3?.pools?.code?.limit) || DEFAULT_POOLS.code,
  review: Number(cfg?.orchestrator?.t3?.pools?.review?.limit) || DEFAULT_POOLS.review,
})
// Pool của T3 dùng chung TOÀN SERVER, nên tên pool phải mang hậu tố scope. Thiếu hậu tố thì
// mọi project trên máy tranh nhau một giới hạn.
const POOL_PREFIX = "wavefront"
// Giá trị phạm vi là TÊN NHÃN ĐẦY ĐỦ (`repo/auth`), nên nó mang dấu `/`. Làm sạch trước khi
// ghép vào tên pool; vẫn phải là song ánh, nếu không hai phạm vi gộp vào một pool.
const poolKey = (scope: string) => scope.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase()
const codePool = (scope: string) => `${POOL_PREFIX}-code-${poolKey(scope)}`
const reviewPool = (scope: string) => `${POOL_PREFIX}-review-${poolKey(scope)}`

const verifyText = (cfg: any) =>
  Object.entries(cfg?.verify ?? {})
    .filter(([k, v]) => v && k !== "cores" && !String(v).startsWith("<"))
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n") || "- (repo chưa khai verify trong .wavefront/config.yaml: chạy lint + test có sẵn của repo)"

const VERIFY_RULE = `verifyPassed=true khi MỌI lệnh verify pass, HOẶC mọi lỗi còn lại đều có sẵn trên nhánh gốc — và chứng minh bằng cách chạy ĐÚNG lệnh đó trên origin/<base>, liệt kê trong summary. Lỗi MỚI do thay đổi của bạn → verifyPassed=false.`
const RULES = `Chạy KHÔNG người trông: không hỏi người, không plan mode. Bị chặn thì vẫn trả kết quả với verifyPassed=false và lý do trong summary.
KHÔNG chạy formatter toàn repo. KHÔNG --no-verify. KHÔNG sửa trạng thái/nhãn/mô tả của work item (workflow lo việc đó). KHÔNG đụng repo khác. Commit và PR chỉ mang mã của chính item này.`

// spec-lint: mảng rỗng = spec đạt. Script exit khác 0 khi có ERROR, nhưng JSON vẫn ra stdout.
const specProblems = (lint: string, spec: string): string[] => {
  if (lint === "" || !fs.existsSync(lint)) return []
  let out = ""
  try {
    out = execFileSync("node", [lint, "--json"], { input: spec, env: ENV, encoding: "utf8", timeout: 30_000 })
  } catch (e: any) {
    out = String(e?.stdout ?? "")
  }
  try {
    return JSON.parse(out).findings.filter((f: any) => f.level === "ERROR").map((f: any) => String(f.msg))
  } catch {
    return []
  }
}

// RAM fuse — cầu chì để dispatch không nhận thêm việc khi máy hết RAM. macOS ONLY
// (sysctl + memory_pressure). Trên Linux thì đổi sang /proc/meminfo, hoặc bỏ cầu chì.
function ramFuse(): string | null {
  if (os.platform() !== "darwin") return null
  try {
    const level = Number(sh("sysctl", ["-n", "kern.memorystatus_vm_pressure_level"]) || 1)
    const free = Number(sh("memory_pressure", []).split("free percentage:").pop()!.split("%")[0])
    if (level >= 4) return `memory pressure level ${level}`
    if (free < MIN_FREE_PCT) return `RAM free ${free}% < ${MIN_FREE_PCT}%`
    return null
  } catch (e) {
    return `không đọc được RAM (${e})`
  }
}

// ---------------------------------------------------------------------------------------
// schema
// ---------------------------------------------------------------------------------------
const fail = (e: unknown) => (e instanceof Error ? e : new Error(String(e)))
// Mọi side effect nằm trong một step CÓ TÊN, để replay không chạy lại nó.
// TÊN STEP PHẢI DUY NHẤT TRONG MỘT RUN: hai step cùng tên làm T3 tạm dừng run. Bước trong
// vòng lặp mang hậu tố vòng, nhánh dự phòng mang tên riêng.
const data = <A>(name: string, returns: any, f: () => Promise<A> | A) =>
  T3.step(name, { returns }, Effect.tryPromise({ try: async () => f(), catch: fail }))
const act = (name: string, f: () => Promise<unknown> | unknown) => data(name, Schema.Null, async () => (await f(), null))

const Tier = Schema.Literals(["cheap", "default", "strong"])
const Finding = Schema.Struct({
  id: Schema.String,
  severity: Schema.Literals(["P0", "P1", "P2"]),
  file: Schema.String,
  summary: Schema.String,
  status: Schema.Literals(["open", "fixed"]),
})
const Review = Schema.Struct({
  verdict: Schema.Literals(["APPROVED", "CHANGES_REQUESTED"]),
  headSha: Schema.String,
  reviewFile: Schema.String,
  findings: Schema.Array(Finding),
})
const Coded = Schema.Struct({
  worktreePath: Schema.String,
  headSha: Schema.String,
  verifyPassed: Schema.Boolean,
  summary: Schema.String,
  needsSplit: Schema.Boolean,
  splitReason: Schema.String,
})
const Fixed = Schema.Struct({ headSha: Schema.String, verifyPassed: Schema.Boolean, summary: Schema.String })
const PrText = Schema.Struct({ title: Schema.String, body: Schema.String })
const Opened = Schema.Struct({ url: Schema.String })
const GateOut = Schema.Struct({ pass: Schema.Boolean, summary: Schema.String, findings: Schema.Array(Schema.String) })
const Verdict = Schema.Struct({ verdict: Schema.Literals(["task", "epic", "unsure"]), reason: Schema.String })
const PlanTask = Schema.Struct({
  key: Schema.String,
  title: Schema.String,
  scope: Schema.String,
  type: Schema.Literals(["feature", "bug", "tech-debt", "change-request"]),
  tier: Tier,
  spec: Schema.String,
  dependsOn: Schema.Array(Schema.String),
})
const Plan = Schema.Struct({
  summary: Schema.String,
  planPath: Schema.String,
  waves: Schema.Array(Schema.Struct({ tasks: Schema.Array(PlanTask) })),
})
const Claim = Schema.Struct({
  blocked: Schema.NullOr(Schema.String),
  id: Schema.String,
  title: Schema.String,
  spec: Schema.String,
  url: Schema.String,
  scope: Schema.String,
  repoPath: Schema.String,
  base: Schema.String,
  branch: Schema.String,
  tier: Tier,
  mode: Schema.Literals(["feature", "bugfix", "rework"]),
  autoMerge: Schema.Boolean,
  coder: Schema.NullOr(ModelSelS),
  reviewer: Schema.NullOr(ModelSelS),
  prWriter: Schema.NullOr(ModelSelS),
  verify: Schema.String,
  askChannel: Schema.String,
  riskyPaths: Schema.Array(Schema.String),
  pools: Schema.Struct({ code: Schema.Number, review: Schema.Number }),
  context: Schema.String,
})
const CiState = Schema.Struct({ failing: Schema.Array(Schema.String), pending: Schema.Number, error: Schema.NullOr(Schema.String) })

// `gh pr checks` exit 1 khi có check đỏ, exit 8 khi còn check chờ; JSON vẫn ra stdout cả hai lần.
function ciState(prUrl: string, cwd: string): typeof CiState.Type {
  let out = ""
  try {
    out = execFileSync("gh", ["pr", "checks", prUrl, "--json", "name,bucket"], { cwd, env: ENV, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120_000 })
  } catch (e: any) {
    out = String(e?.stdout ?? "")
    if (!out.trim() && /no checks reported/i.test(String(e?.stderr ?? ""))) return { failing: [], pending: 0, error: null }
    if (!out.trim()) return { failing: [], pending: 0, error: String(e?.stderr ?? e).slice(0, 300) }
  }
  try {
    const checks: { name: string; bucket: string }[] = JSON.parse(out)
    return {
      failing: checks.filter((x) => x.bucket === "fail" || x.bucket === "cancel").map((x) => x.name),
      pending: checks.filter((x) => x.bucket === "pending").length,
      error: null,
    }
  } catch {
    return { failing: [], pending: 0, error: `gh pr checks: ${out.slice(0, 200)}` }
  }
}
const openFindings = (r: { findings: ReadonlyArray<{ severity: string; status: string }> }) => r.findings.filter((f) => f.status === "open")
const blocking = (r: { findings: ReadonlyArray<{ severity: string; status: string }> }) => openFindings(r).filter((f) => f.severity !== "P2")

// Điều kiện quét — KIỂM LẠI TỪ ĐẦU, kể cả khi thread điều khiển đã lọc rồi.
// Cổng `backlog -> todo` là của NGƯỜI: hàm này không bao giờ nhận một item còn ở backlog
// vì một lý do khác ngoài "blocker đã xong hết".
const scopeOf = (i: Item, repos: Record<string, unknown>) => {
  const s = (i.scope ?? []).filter((x) => x in repos)
  return s.length === 1 ? s[0] : null
}
const openBlockers = (i: Item) => i.blocked_by ?? []
const ready = (i: Item) => i.gate === "agent-ready" && openBlockers(i).length === 0
const scanOk = (i: Item, tier: string, repos: Record<string, unknown>) =>
  i.tier === tier && ready(i) && (tier === "epic" || scopeOf(i, repos) !== null)
// Ai quyết taskization: trường `tier` trước; một run classify rẻ khi tier thiếu hoặc spec
// gợi ý việc lớn (dòng `Model: plan`, `Size: L/XL`).
// `tier` là enum bắt buộc, nên "item chưa có tier" KHÔNG nhìn thấy được ở đây — một item mà
// tracker chưa biết xếp tầng nào thì adapter tracker trả về với cổng khác `agent-ready`.
// Còn lại một tín hiệu: spec tự nói nó lớn.
const needsClassify = (i: Item) => {
  if (!ready(i) || i.tier !== "task") return false
  const d = i.spec_markdown ?? ""
  return /Model:\s*plan/i.test(d) || /\bSize:\s*X?L\b/i.test(d)
}

// ---------------------------------------------------------------------------------------
// wavefront-task — một work item, một PR: claim → code → review ≤3 → PR → CI → cổng merge → đóng
// ---------------------------------------------------------------------------------------
type TaskInput = { item: string; attempt?: number; dryRun?: boolean; until?: "claim" }
const task = T3.workflow(
  "wavefront-task",
  {
    version: 1,
    payload: Schema.Struct({
      item: Schema.String,
      attempt: Schema.optional(Schema.Number),
      dryRun: Schema.optional(Schema.Boolean),
      until: Schema.optional(Schema.Literal("claim")),
    }),
    asks: { merge: "Merge PR?" },
  },
  (input: TaskInput, run: { id: string }) =>
    Effect.gen(function* () {
      const id = input.item.toUpperCase()
      const live = !input.dryRun
      const attempt = input.attempt ?? 1
      const repos = yield* T3.step("repos", { returns: RepoMap }, repoMap())
      const trackerPath = yield* T3.step("tracker-module", { returns: Schema.String }, trackerModulePath())
      const opsThread = `${HOME}/.t3/wavefront-ops-thread`
      // Ghi lên tracker chỉ chạy khi live; dry thì bỏ qua, nhưng bước vẫn có tên và vẫn replay được.
      const write = (name: string, f: (t: Tracker) => Promise<unknown>) =>
        act(name, async () => (live ? f(await loadTracker(trackerPath)) : null))
      // `ask_channel`: `t3` = chỉ hỏi qua T3.ask, không comment lên tracker. `T3.ask` không
      // tắt được — nó LÀ chỗ quyết định; cờ này chỉ chọn có nhắc người trên tracker hay không.
      const askOnTracker = (name: string, f: (t: Tracker) => Promise<unknown>) =>
        act(name, async () => (live && c.askChannel !== "t3" ? f(await loadTracker(trackerPath)) : null))
      yield* T3.title(`${id} · task`)
      yield* T3.tags(["wavefront", "task", id.toLowerCase()])

      // 1. claim
      const c = yield* data("claim", Claim, async () => {
        const t = await loadTracker(trackerPath)
        const i = await t.get(id)
        const scope = scopeOf(i, repos)
        const empty = {
          id, title: i.title, spec: i.spec_markdown ?? "", url: i.url ?? "", scope: scope ?? "", repoPath: "",
          base: "", branch: "", tier: "default" as const, mode: "feature" as const, autoMerge: false,
          coder: null, reviewer: null, prWriter: null, verify: "", askChannel: "both",
          riskyPaths: [] as string[], context: "",
          pools: DEFAULT_POOLS,
        }
        if (!scope) return { ...empty, blocked: "item cần đúng một nhãn phạm vi đã biết (wavefront.repos)" }
        if (!["todo", "in_progress"].includes(i.state)) return { ...empty, blocked: `item đang ở ${i.state}, không phải todo` }
        const repoPath = repos[scope].path
        const boot = integrationConfig(repoPath)
        const integration = boot?.branches?.integration ?? "main"
        const prefix = boot?.branches?.feature_prefix ?? "feature/"
        const tier = ((i.spec_markdown ?? "").match(/Model:\s*(cheap|default|strong)/i)?.[1]?.toLowerCase() ?? "default") as "cheap" | "default" | "strong"
        const mode = i.rework ? "rework" : i.type === "bug" || i.kind === "FIX" ? "bugfix" : "feature"
        // Nhánh epic (do workflow `epic` tạo) là base khi nó có trên origin.
        let base = integration
        if (i.parent) {
          const epicBranch = `${prefix}${i.parent.toLowerCase()}`
          if (shOk("git", ["ls-remote", "--exit-code", "--heads", "origin", epicBranch], repoPath)) base = epicBranch
        }
        // Tier, reviewer, verify, pool, luật merge: đọc config trên origin/<base> — nhánh task
        // sẽ dựng lên, KHÔNG phải nhánh checkout cục bộ đang đứng.
        const cfg = base === integration ? boot : readConfig(repoPath, base)
        const m = cfg?.orchestrator?.merge ?? {}
        const isEpicBase = base !== integration && base !== (cfg?.branches?.main ?? "main")
        const spec = i.spec_markdown ?? ""
        // So với MỌI trường mang nhãn của envelope. Lưu ý `acceptance` đã bị BỎ TIỀN TỐ bởi
        // adapter tracker (nhãn `ctkt/churn` về đây là `"churn"`), nên một pattern `ctkt/*`
        // KHÔNG khớp nó — muốn chặn theo nhóm nghiệm thu thì khai tên trần.
        const labelish = [...(i.scope ?? []), ...(i.area ?? []), ...(i.acceptance ?? []), ...(i.type ? [i.type] : []), ...(i.kind ? [i.kind] : [])]
        const ownerLabel = (m.owner_labels ?? []).some((p: string) =>
          labelish.some((l) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`).test(l)))
        const ownerMarker = (m.owner_spec_markers ?? ["Merge: owner"]).some((s: string) => spec.includes(s))
        // Không khai `orchestrator.merge` = KHÔNG tự merge gì (`=== true`, không phải
        // `!== false`). `auto_epic_branches` phủ cả nhánh epic do workflow tạo và `feat/*`.
        const autoEpic = m.auto_epic_branches === true && (isEpicBase || base.startsWith("feat/"))
        const autoMerge = (autoEpic || (m.auto_bases ?? []).includes(base)) && !ownerLabel && !ownerMarker
        if (live && input.until !== "claim") {
          await t.setState(i.id, "in_progress")
          await t.comment(i.id, `T3 nhận ${id} (run \`${run.id}\`, lần ${attempt}, tier ${tier}, nhánh gốc \`${base}\`).`)
        }
        return {
          ...empty, blocked: null, repoPath, base, branch: `wf/${id.toLowerCase()}`, tier, mode, autoMerge,
          coder: tierModel(cfg, tier) ?? null,
          reviewer: reviewerModel(cfg, tier === "strong" ? "strong" : "default") ?? null,
          prWriter: namedModel(cfg, "pr_writer_model", "cheap") ?? null,
          verify: verifyText(cfg),
          askChannel: str(cfg?.orchestrator?.t3?.ask_channel) ?? "both",
          riskyPaths: (m.risky_paths ?? []) as string[],
          context: i.last_comment ?? "",
          pools: poolLimits(cfg),
        }
      })
      if (c.blocked) {
        yield* act("notify-blocked", () => notifyOps(opsThread, `${id}: không nhận được — ${c.blocked}`))
        return yield* T3.stop(c.blocked)
      }
      if (c.url) yield* T3.subject(c.url)
      yield* T3.tags(["wavefront", "task", id.toLowerCase(), c.scope]) // dispatch đếm run theo tag này
      if (input.until === "claim") return c // xem trước task sẽ chạy với gì
      const blockedStop = (why: string) =>
        Effect.gen(function* () {
          yield* askOnTracker(`ask-owner/${why.slice(0, 20)}`, (t) => t.comment(c.id, `BỊ CHẶN (T3, run \`${run.id}\`)\n${why}`))
          yield* act(`notify/${why.slice(0, 20)}`, () => notifyOps(opsThread, `${id} BỊ CHẶN: ${why.slice(0, 300)}`))
          return yield* T3.stop(why)
        })

      // 2. code — agent tự đánh giá quy mô TRƯỚC khi sửa; quá lớn thì trả needsSplit
      const modeBrief =
        c.mode === "bugfix"
          ? "Đây là bug: viết test tái hiện, chạy cho ĐỎ trước, rồi mới sửa cho xanh."
          : c.mode === "rework"
            ? `Đây là rework: người duyệt trả lại. Đọc comment gần nhất dưới đây, sửa đúng điều được yêu cầu trên nhánh ${c.branch}.\n${c.context}`
            : ""
      const workspace =
        c.mode === "rework"
          ? { type: "worktree", baseRef: c.branch, branch: `${c.branch}-r${attempt}`, startFromOrigin: true }
          : { type: "worktree", baseRef: c.base, branch: c.branch, startFromOrigin: true }
      const coded = yield* T3.within(codePool(c.scope), { limit: c.pools.code }, T3.agent("code", {
        project: c.repoPath,
        ...withModel(c.coder ?? undefined),
        title: `${id} code`,
        runtimeMode: "full-access",
        workspace,
        timeout: "60 minutes",
        quiet: "3 minutes",
        returns: Coded,
        brief: `Bạn làm work item ${id} trong worktree hiện tại.
# ${c.title}
${c.spec}
-----
${modeBrief}
Làm đúng và chỉ mục "Phải xây"/"Phải sửa". Giữ diff nhỏ nhất. Đọc .wavefront/ và AGENTS.md/CLAUDE.md của repo trước khi sửa.
Verify (từ .wavefront/config.yaml):
${c.verify}
${VERIFY_RULE}
${RULES}
TRƯỚC KHI SỬA, đánh giá quy mô. Nếu việc phải sửa hơn một repo, phải tách thành nhiều PR, hoặc quá lớn để làm an toàn trong một PR: KHÔNG sửa gì, trả needsSplit=true, splitReason (vì sao, nên tách thế nào), verifyPassed=false, headSha="". Ngược lại needsSplit=false, splitReason="".
Xong thì commit (message theo quy ước repo, nhắc ${id}). KHÔNG push, KHÔNG mở PR.
Trả về: worktreePath (= \`pwd\`), headSha, verifyPassed, summary, needsSplit, splitReason.`,
      }))
      // needsSplit = đường vào taskization tự động. Plan VẪN chờ người duyệt (workflow epic).
      if (coded.value.needsSplit) {
        const why = coded.value.splitReason
        yield* write("split", (t) => t.comment(c.id, `T3 dừng ${id}: việc cần tách (taskization). Lý do: ${why}\nĐã chuyển sang workflow epic; plan sẽ chờ bạn duyệt.`))
        yield* T3.step("start-epic", { returns: Schema.String },
          T3.start(epic, { item: id, ...(input.dryRun ? { dryRun: true } : {}) }, { key: `epic:${id}` }).pipe(Effect.map((s: any) => String(s.runId ?? ""))))
        yield* act("notify-split", () => notifyOps(opsThread, `${id}: agent code báo cần tách — ${why.slice(0, 300)}. Đã start epic.`))
        return yield* T3.stop(`needsSplit: ${why}`)
      }
      if (!coded.value.verifyPassed) return yield* blockedStop(`Verify đỏ sau bước code: ${coded.value.summary}`)
      const worktree = coded.value.worktreePath
      const codeThread = coded.thread

      // 3. review ≤ MAX_REVIEW_ROUNDS. Tên step mang số vòng.
      let reviewerThread: typeof codeThread | undefined
      let review: typeof Review.Type | undefined
      let prevSha = ""
      let round = 1
      for (;; round++) {
        const file = `review/round-${round}.md`
        const scope = round === 1
          ? `Review toàn bộ \`git diff origin/${c.base}...HEAD\`.`
          : `Chỉ kiểm lại các phát hiện cũ (id giữ nguyên, status fixed/open) và phần mới \`git diff ${prevSha}..HEAD\`.`
        const brief = `Bạn là reviewer (vòng ${round}/${MAX_REVIEW_ROUNDS}) cho ${id} trong worktree ${worktree}. KHÔNG sửa code, KHÔNG commit, KHÔNG push.
# ${c.title}
${c.spec}
-----
${scope}
Kiểm tính đúng so với spec, test đỏ/xanh thật, rủi ro hồi quy. Được chạy các lệnh verify:
${c.verify}
Phân loại: P0 (hỏng/nguy hiểm), P1 (sai yêu cầu, phải sửa trước PR), P2 (nên sửa, không chặn).
Ghi ${worktree}/${file} (id/severity/file:line/mô tả/cách sửa + dòng kết luận). Thêm review/ vào .git/info/exclude nếu chưa có.
APPROVED nếu không còn P0/P1 mở, ngược lại CHANGES_REQUESTED.
Trả về: verdict, headSha, reviewFile, findings (toàn bộ, gồm cả cũ đã fixed).`
        const reviewed = yield* T3.within(reviewPool(c.scope), { limit: c.pools.review }, T3.agent(
          `review-${round}`,
          reviewerThread === undefined
            ? { project: c.repoPath, ...withModel(c.reviewer ?? undefined), title: `${id} review`, runtimeMode: "full-access", workspace: { type: "existing_worktree", worktreePath: worktree }, timeout: "30 minutes", quiet: "3 minutes", returns: Review, brief }
            // Gửi tiếp vào thread đã có thì CẤM truyền lại project/model/workspace.
            : { thread: reviewerThread, timeout: "30 minutes", quiet: "3 minutes", returns: Review, brief },
        ))
        reviewerThread = reviewed.thread
        review = reviewed.value
        prevSha = review.headSha
        if (blocking(review).length === 0 || round >= MAX_REVIEW_ROUNDS) break
        const fixed = yield* T3.within(codePool(c.scope), { limit: c.pools.code }, T3.agent(`fix-${round}`, {
          thread: codeThread,
          timeout: "45 minutes",
          quiet: "3 minutes",
          returns: Fixed,
          brief: `Reviewer kết luận CHANGES_REQUESTED ở vòng ${round}. Đọc ${worktree}/${file}. Sửa trong MỘT lần mọi P0/P1 còn mở (P2 nếu rẻ và an toàn). Chạy lại verify, commit (không amend, không push).
${RULES}
Trả về: headSha, verifyPassed, summary.`,
        }))
        if (!fixed.value.verifyPassed) return yield* blockedStop(`Verify đỏ sau fix vòng ${round}: ${fixed.value.summary}`)
      }
      const final = review!
      if (blocking(final).length > 0) return yield* blockedStop(`${blocking(final).length} P0/P1 vẫn mở sau ${round} vòng review. Xem ${worktree}/review/.`)
      const debt = openFindings(final).filter((f) => f.severity === "P2")
      const debtText = debt.length === 0 ? "Không có." : debt.map((f) => `- [${f.id}] ${f.file}: ${f.summary}`).join("\n")

      // 4. PR = push (script) + chữ (model rẻ, thread mới) + gh (script).
      // Thread code đắt và ngữ cảnh dài; viết title/body không cần ngữ cảnh code.
      // Worktree bẩn hoặc push lỗi → quay về đường cũ: chạy tiếp trên thread code.
      const pushed = yield* data("pr-push", Schema.Struct({ ok: Schema.Boolean, reason: Schema.String }), () => {
        const dirty = sh("git", ["status", "--porcelain"], worktree).split("\n").filter((l) => l.trim() !== "" && !/\sreview\//.test(l))
        if (dirty.length > 0) return { ok: false, reason: `worktree còn ${dirty.length} file chưa commit` }
        return shOk("git", ["push", "-u", "origin", `HEAD:${c.branch}`], worktree) === null ? { ok: false, reason: "git push lỗi" } : { ok: true, reason: "" }
      })
      let prUrl: string
      if (pushed.ok) {
        const text = yield* T3.agent("pr-text", {
          project: c.repoPath,
          ...withModel(c.prWriter ?? undefined),
          title: `${id} pr`,
          runtimeMode: "full-access",
          workspace: { type: "existing_worktree", worktreePath: worktree },
          timeout: "10 minutes",
          returns: PrText,
          brief: `Bạn CHỈ viết chữ cho PR của ${id} (${c.title}). KHÔNG sửa file, KHÔNG commit, KHÔNG push, KHÔNG gọi gh.
Đọc: \`git log --oneline origin/${c.base}..HEAD\`, \`git diff --stat origin/${c.base}...HEAD\`, và ${worktree}/review/round-*.md.
Trả về:
- title: tóm tắt thay đổi bằng tiếng Anh, tối đa 70 ký tự, không lặp mã ${id}.
- body: Markdown gồm "## Thay đổi" (gạch đầu dòng theo file/khối chính); dòng "Item: ${id}"; "## Review cục bộ (${round} vòng)"; "## DEBT (P2)" chép nguyên văn:
${debtText}`,
        })
        const opened = yield* data("pr-open", Schema.NullOr(Schema.String), () => {
          const bodyFile = `${worktree}/review/pr-body.md`
          fs.mkdirSync(`${worktree}/review`, { recursive: true })
          fs.writeFileSync(bodyFile, text.value.body)
          if (c.mode === "rework") {
            const url = shOk("gh", ["pr", "view", c.branch, "--json", "url", "-q", ".url"], worktree)
            if (url) shOk("gh", ["pr", "comment", url, "--body-file", bodyFile], worktree)
            return url
          }
          return shOk("gh", ["pr", "create", "--base", c.base, "--head", c.branch, "--title", `${id} ${text.value.title}`.slice(0, 120), "--body-file", bodyFile], worktree)
            ?? shOk("gh", ["pr", "view", c.branch, "--json", "url", "-q", ".url"], worktree)
        })
        if (opened === null) return yield* blockedStop(`Đã push ${c.branch} nhưng không mở/tìm được PR vào ${c.base}.`)
        prUrl = opened.trim().split("\n").pop()!
      } else {
        // Nhánh dự phòng mang TÊN STEP RIÊNG (`pr-fallback`), không trùng `pr-open`.
        const pr = yield* T3.agent("pr-fallback", {
          thread: codeThread,
          timeout: "15 minutes",
          returns: Opened,
          brief: `Review cục bộ APPROVED sau ${round} vòng, nhưng bước push bằng script không đi được (${pushed.reason}).
1. Xử lý phần còn dở, commit cho sạch worktree.
2. \`git push -u origin HEAD:${c.branch}\`.
3. ${c.mode === "rework" ? `comment lên PR cũ của nhánh đó (gh pr comment)` : `mở PR (không draft) vào \`${c.base}\``}, body gồm tóm tắt thay đổi, dòng "Item: ${id}", mục review ${round} vòng, và mục DEBT (P2):
${debtText}
KHÔNG merge, KHÔNG bật auto-merge. Trả về: url của PR.`,
        })
        prUrl = pr.value.url
      }
      yield* write("in-review", async (t) => {
        await t.setState(c.id, "review")
        await t.comment(c.id, `T3: PR ${prUrl} (review cục bộ ${round} vòng, ${debt.length} P2 ghi DEBT).`)
      })
      const prRef = { project: c.repoPath, url: prUrl }

      // 5. CI — xanh chỉ khi mọi check pass hoặc skip. Chờ/không đọc được KHÔNG phải xanh.
      let ciFixes = 0
      for (let n = 0; ; n++) {
        const standing = yield* T3.pullRequests.wait(`ci-${n}`, prRef, { until: "checks", timeout: "3 hours" })
        if (Option.isNone(standing)) return yield* blockedStop(`CI chưa chạy xong sau 3 giờ. PR ${prUrl}`)
        const ci = yield* data(`ci-state-${n}`, CiState, () => ciState(prUrl, c.repoPath))
        if (ci.error) return yield* blockedStop(`Không đọc được CI của ${prUrl}: ${ci.error}`)
        if (ci.pending > 0) {
          if (n >= 5) return yield* blockedStop(`CI vẫn còn ${ci.pending} check chờ sau ${n + 1} lần đợi. PR ${prUrl}`)
          continue
        }
        if (ci.failing.length === 0) break
        if (ciFixes >= MAX_CI_FIXES) return yield* blockedStop(`CI vẫn đỏ sau ${ciFixes} lần sửa: ${ci.failing.join(", ")}. PR ${prUrl}`)
        ciFixes++
        const failing = ci.failing
        const fixed = yield* T3.within(codePool(c.scope), { limit: c.pools.code }, T3.agent(`ci-fix-${ciFixes}`, {
          thread: codeThread,
          timeout: "45 minutes",
          quiet: "3 minutes",
          returns: Fixed,
          brief: `CI của PR ${prUrl} đỏ: ${failing.join(", ")}. Xem log bằng \`gh pr checks ${prUrl}\` và \`gh run view <id> --log-failed\`. Sửa, chạy lại verify, commit, push (\`git push origin HEAD:${c.branch}\`).
${RULES}
Trả về: headSha, verifyPassed, summary.`,
        }))
        if (!fixed.value.verifyPassed) return yield* blockedStop(`Không sửa được CI: ${fixed.value.summary}`)
      }

      // 6. cổng merge. Tự merge chỉ khi: config cho phép base này, CI xanh, review APPROVED,
      // và PR KHÔNG chạm file risky. Mọi đường merge đều đọc lại head SHA ngay trước lệnh.
      const mergeSquash = (name: string) =>
        data(name, Schema.Boolean, () => {
          const head = sh("gh", ["pr", "view", prUrl, "--json", "headRefOid", "-q", ".headRefOid"], c.repoPath).trim()
          shOk("gh", ["pr", "merge", prUrl, "--squash", "--match-head-commit", head], c.repoPath)
          return shOk("gh", ["pr", "view", prUrl, "--json", "state", "-q", ".state"], c.repoPath) === "MERGED"
        })
      let merged = false
      if (c.autoMerge) {
        const risky = yield* data("risky-files", Schema.String, () => {
          const res = c.riskyPaths.map((p) => new RegExp(p, "i"))
          return sh("gh", ["pr", "diff", prUrl, "--name-only"], c.repoPath).split("\n").filter((f) => res.some((r) => r.test(f))).join(", ")
        })
        if (risky === "") merged = yield* mergeSquash("auto-merge")
        else yield* act("notify-risky", () => notifyOps(opsThread, `${id}: PR ${prUrl} chạm file cần người xem: ${risky}`))
      }
      if (!merged) {
        yield* askOnTracker("ask-merge", (t) => t.comment(c.id, `PR ${prUrl} chờ bạn quyết merge vào \`${c.base}\` (CI xanh, review cục bộ ${round} vòng).`))
        yield* act("notify-merge", () => notifyOps(opsThread, `${id}: PR ${prUrl} chờ owner. Trả lời câu hỏi "merge" trong Workflows.`))
        const answer = yield* T3.ask("merge", {
          title: `${id}: merge PR vào ${c.base}?`,
          kind: "merge",
          choices: [
            { value: "merge", description: "Workflow merge squash" },
            { value: "merged", description: "Tôi đã tự merge" },
            { value: "stop", description: "Không merge", requireReason: true },
          ],
          links: [{ label: "PR", url: prUrl }, ...(c.url ? [{ label: id, url: c.url }] : [])],
          timeout: "7 days",
        })
        const choice = answer._tag === "Some" ? answer.value.choice : "timeout"
        if (choice === "merge") yield* mergeSquash("merge-after-ask")
        if (choice === "stop" || choice === "timeout") return yield* T3.stop(`Owner chưa merge (${choice}). PR ${prUrl} để nguyên.`)
      }
      const state = yield* data("pr-state", Schema.String, () => shOk("gh", ["pr", "view", prUrl, "--json", "state", "-q", ".state"], c.repoPath) ?? "UNKNOWN")
      if (state !== "MERGED") return yield* T3.stop(`PR ${prUrl} ở trạng thái ${state}, không đóng item.`)

      // 7. đóng item, đẩy P2 thành DEBT
      yield* write("close", async (t) => {
        await t.comment(c.id, `## Hoàn thành (T3, run \`${run.id}\`)
- Phạm vi: ${c.scope} · nhánh đích \`${c.base}\` · PR ${prUrl}
- Đã làm: ${coded.value.summary}
- Review cục bộ: ${round} vòng, kết luận ${final.verdict}
- DEBT: ${debt.length === 0 ? "không có" : debt.map((f) => f.id).join(", ")}`)
        await t.setState(c.id, "done")
        for (const f of debt)
          await t.create({
            title: `DEBT — ${f.summary.slice(0, 80)}`,
            spec_markdown: `Phát hiện P2 khi review ${id} (${prUrl}).\n\n- File: ${f.file}\n- Hệ quả: ${f.summary}`,
            state: "backlog", // cổng backlog -> todo là của NGƯỜI
            gate: "needs-human",
            tier: "task",
            type: "tech-debt",
            scope: [c.scope],
          })
      })
      yield* T3.step("item-done", { returns: Schema.Number }, T3.signalAll({ channel: "item-done" }, { item: id }))
      yield* act("notify-done", () => notifyOps(opsThread, `${id} done: ${prUrl}`))
      return { pr: prUrl, rounds: round, debt: debt.map((f) => f.id) }
    }),
)

// ---------------------------------------------------------------------------------------
// wavefront-epic — taskization → NGƯỜI duyệt plan → tạo item + blocker theo wave →
// theo từng wave → gate wave → PR nhánh epic vào nhánh tích hợp
// ---------------------------------------------------------------------------------------
type EpicInput = { item: string; dryRun?: boolean }
const epic = T3.workflow(
  "wavefront-epic",
  { version: 1, payload: Schema.Struct({ item: Schema.String, dryRun: Schema.optional(Schema.Boolean) }), asks: { plan: "Duyệt plan epic?" } },
  (input: EpicInput, run: { id: string }) =>
    Effect.gen(function* () {
      const id = input.item.toUpperCase()
      const live = !input.dryRun
      const repos = yield* T3.step("repos", { returns: RepoMap }, repoMap())
      const trackerPath = yield* T3.step("tracker-module", { returns: Schema.String }, trackerModulePath())
      const opsThread = `${HOME}/.t3/wavefront-ops-thread`
      yield* T3.title(`${id} · epic`)
      yield* T3.tags(["wavefront", "epic", id.toLowerCase()])
      const e = yield* data("read", Schema.Struct({ id: Schema.String, title: Schema.String, spec: Schema.String, url: Schema.String, project: Schema.String, planner: Schema.NullOr(ModelSelS) }), async () => {
        const t = await loadTracker(trackerPath)
        const i = await t.get(id)
        const scope = scopeOf(i, repos)
        const project = scope ? repos[scope].path : Object.values(repos)[0]?.path ?? process.cwd()
        return {
          id: i.id, title: i.title, spec: i.spec_markdown ?? "", url: i.url ?? "", project,
          planner: (scope ? tierModel(integrationConfig(repos[scope].path), "strong") : null) ?? null,
        }
      })
      if (e.url) yield* T3.subject(e.url)

      // plan → lint → cổng plan. `plan_gate: auto` chỉ tự đi tiếp khi số subtask <= auto_below.
      const scopeList = Object.keys(repos).join(", ")
      let plan = yield* T3.agent("plan", {
        project: e.project,
        ...withModel(e.planner ?? undefined),
        title: `${id} plan`,
        runtimeMode: "full-access",
        timeout: "90 minutes",
        quiet: "5 minutes",
        returns: Plan,
        brief: `Chạy skill wavefront:epic-taskization cho epic ${id}.
# ${e.title}
${e.spec}
-----
Chia thành wave → task; mỗi task = 1 PR trong ĐÚNG MỘT phạm vi (${scopeList}). Spec mỗi task theo spec-template của dự án.
Chọn tier cheap/default/strong theo luật trong adapters/orchestrator/README.md §Model tier. dependsOn dùng key task.
Ghi plan đầy đủ ra file trong .wavefront/epics/ (KHÔNG commit), trả đường dẫn tuyệt đối ở planPath.
KHÔNG tạo item trên tracker, KHÔNG sửa code. ${RULES}`,
      })
      const lintPath = yield* T3.step("spec-lint-module", { returns: Schema.String }, specLintPath())
      for (let r = 1; ; r++) {
        // Lint plan TRƯỚC cổng người: owner không phải là người bắt spec thiếu mục.
        const bad = yield* data(`lint-${r}`, Schema.Array(Schema.String), () =>
          plan.value.waves.flatMap((w) => w.tasks).flatMap((t) => [
            ...(t.scope in repos ? [] : [`${t.key}: phạm vi ${t.scope} không hợp lệ`]),
            ...specProblems(lintPath, t.spec).map((x) => `${t.key}: ${x}`),
          ]))
        let reason = ""
        if (bad.length === 0) {
          const n = plan.value.waves.reduce((x, w) => x + w.tasks.length, 0)
          const cfgT3 = yield* data(`plan-gate-${r}`, Schema.Struct({ mode: Schema.String, below: Schema.Number }), () => {
            const first = plan.value.waves[0]?.tasks[0]?.scope
            const cfg = first && first in repos ? integrationConfig(repos[first].path) : {}
            return { mode: String(cfg?.orchestrator?.t3?.plan_gate ?? "ask"), below: Number(cfg?.orchestrator?.t3?.auto_below) || 0 }
          })
          if (cfgT3.mode === "auto" && n <= cfgT3.below) break
          if (live) yield* act(`ask-plan-${r}`, async () => (await loadTracker(trackerPath)).comment(e.id, `Plan epic chờ bạn duyệt: ${plan.value.waves.length} wave, ${n} task. File: ${plan.value.planPath}`))
          yield* act(`notify-plan-${r}`, () => notifyOps(opsThread, `${id}: plan chờ duyệt (${plan.value.waves.length} wave, ${n} task). File: ${plan.value.planPath}`))
          const answer = yield* T3.ask(`plan-${r}`, {
            title: `${id}: duyệt plan ${plan.value.waves.length} wave?`,
            kind: "plan",
            choices: [
              { value: "approve", description: "Tạo item trên tracker" },
              { value: "revise", description: "Gửi lại planner", requireReason: true },
              { value: "stop", description: "Dừng epic" },
            ],
            data: { summary: plan.value.summary, planPath: plan.value.planPath },
            ...(e.url ? { links: [{ label: id, url: e.url }] } : {}),
            timeout: "7 days",
          })
          const choice = answer._tag === "Some" ? answer.value.choice : "stop"
          if (choice === "approve") break
          if (choice === "stop") return yield* T3.stop(`Owner dừng plan ${id}`)
          reason = answer._tag === "Some" ? answer.value.reason ?? "" : ""
        }
        if (r >= MAX_PLAN_ROUNDS) return yield* T3.stop(`Plan ${id} chưa đạt sau ${MAX_PLAN_ROUNDS} lần: ${bad.join("; ").slice(0, 400)}`)
        plan = yield* T3.agent(`replan-${r}`, {
          thread: plan.thread,
          timeout: "60 minutes",
          quiet: "5 minutes",
          returns: Plan,
          brief: `Sửa plan. ${bad.length ? `Lỗi:\n${bad.join("\n")}` : ""}${reason ? `\nOwner yêu cầu: ${reason}` : ""}\nTrả lại TOÀN BỘ plan theo schema.`,
        })
      }

      // tạo item + blocker + nhánh epic. Idempotent qua một file state.
      const P = plan.value
      const Row = Schema.Struct({ key: Schema.String, id: Schema.String, scope: Schema.String })
      const created = yield* data("materialize", Schema.Array(Schema.Array(Row)), async () => {
        const t = await loadTracker(trackerPath)
        const file = `${STATE_DIR}/epic-${id}${live ? "" : ".dry"}.json` // id của bản dry không bao giờ lẫn vào file live
        const done: Record<string, { id: string }> = readJson(file, {})
        const waves: { key: string; id: string; scope: string }[][] = []
        for (const [k, w] of P.waves.entries()) {
          const row = []
          for (const task of w.tasks) {
            if (!done[task.key]) {
              done[task.key] = live
                ? {
                    id: (await t.create({
                      title: task.title,
                      spec_markdown: `${task.spec}\n\nModel: ${task.tier}\nWave: ${k + 1} · key ${task.key} · epic ${id}`,
                      // Wave 1 không có phụ thuộc -> todo (plan đã qua cổng người ở trên).
                      // Mọi wave sau nằm ở backlog; dispatch chỉ nhấc lên khi blocker xong hết.
                      state: k === 0 && task.dependsOn.length === 0 ? "todo" : "backlog",
                      gate: "agent-ready",
                      tier: "task",
                      type: task.type,
                      scope: [task.scope],
                      parent: e.id,
                    })).id,
                  }
                : { id: `dry-${task.key}` }
              writeJson(file, done)
            }
            row.push({ key: task.key, id: done[task.key].id, scope: task.scope })
          }
          waves.push(row)
        }
        if (live && !done["__relations"]) {
          for (const [k, w] of P.waves.entries())
            for (const task of w.tasks) {
              const deps = new Set([...task.dependsOn, ...(k > 0 ? P.waves[k - 1].tasks.map((x) => x.key) : [])])
              for (const d of deps) if (done[d]) await t.block(done[d].id, done[task.key].id)
            }
          writeJson(file, { ...done, __relations: { id: "" } })
          // Một nhánh epic cho mỗi phạm vi, mọc từ origin/<nhánh tích hợp>.
          for (const scope of new Set(P.waves.flatMap((w) => w.tasks.map((x) => x.scope)))) {
            const cfg = integrationConfig(repos[scope].path)
            const integration = cfg?.branches?.integration ?? "main"
            const branch = `${cfg?.branches?.feature_prefix ?? "feature/"}${id.toLowerCase()}`
            sh("git", ["fetch", "origin", integration], repos[scope].path)
            if (!shOk("git", ["ls-remote", "--exit-code", "--heads", "origin", branch], repos[scope].path))
              sh("git", ["push", "origin", `refs/remotes/origin/${integration}:refs/heads/${branch}`], repos[scope].path)
          }
          await t.comment(e.id, `T3 (run \`${run.id}\`): tạo ${Object.keys(done).length - 1} task theo ${P.waves.length} wave. Plan: ${P.planPath}`)
          await t.setState(e.id, "in_progress")
        }
        return waves
      })
      if (!live) return { dryRun: true, waves: created.map((w) => w.map((x) => x.key)) }

      // theo từng wave, rồi gate wave trên nhánh epic
      for (const [k, wave] of created.entries()) {
        for (let attempt = 1; ; attempt++) {
          for (let i = 0; ; i++) {
            const open = yield* data(`wave-${k + 1}-${attempt}-check-${i}`, Schema.Number, async () => {
              const t = await loadTracker(trackerPath)
              let n = 0
              for (const x of wave) {
                const s = (await t.get(x.id)).state
                if (s !== "done" && s !== "canceled") n++
              }
              return n
            })
            if (open === 0) break
            yield* T3.wait(`wave-${k + 1}-${attempt}-wait-${i}`, { returns: Schema.Struct({ item: Schema.String }), channel: "item-done", timeout: "30 minutes" })
          }
          const gates = []
          for (const scope of [...new Set(wave.map((x) => x.scope))]) {
            // Gate wave dùng `orchestrator.reviewer.strong` của repo đó, đọc trên nhánh epic.
            const g0 = yield* data(`gate-model-w${k + 1}-${attempt}-${scope}`, Schema.Struct({ model: Schema.NullOr(ModelSelS), review: Schema.Number }), () => {
              const boot = integrationConfig(repos[scope].path)
              const cfg = readConfig(repos[scope].path, `${boot?.branches?.feature_prefix ?? "feature/"}${id.toLowerCase()}`)
              return { model: reviewerModel(cfg, "strong") ?? null, review: poolLimits(cfg).review }
            })
            const g = yield* T3.within(reviewPool(scope), { limit: g0.review }, T3.agent(`gate-w${k + 1}-${attempt}-${scope}`, {
              project: repos[scope].path,
              ...withModel(g0.model ?? undefined),
              title: `${id} gate wave ${k + 1}`,
              runtimeMode: "full-access",
              workspace: { type: "root" },
              timeout: "45 minutes",
              returns: GateOut,
              brief: `Gate wave ${k + 1} của epic ${id} trên repo này. KHÔNG sửa code, KHÔNG commit, KHÔNG push.
Tạo worktree tạm từ nhánh epic trên origin (\`git fetch origin\`; nhánh = branches.feature_prefix trong .wavefront/config.yaml + "${id.toLowerCase()}"), chạy verify.integration theo .wavefront/config.yaml, đối chiếu tiêu chí hoàn thành của epic dưới đây. Xoá worktree tạm khi xong.
# ${e.title}
${e.spec}
Trả về: pass, summary, findings (mỗi dòng một lỗi, kèm lệnh tái hiện).`,
            }))
            gates.push({ scope, ...g.value })
          }
          const failed = gates.filter((g) => !g.pass)
          if (failed.length === 0) break
          if (attempt >= MAX_GATE_ROUNDS) return yield* T3.stop(`Gate wave ${k + 1} của ${id} vẫn trượt sau ${MAX_GATE_ROUNDS} lần.`)
          // Item FIX chặn wave sau và vào luôn danh sách chờ của wave này.
          const fixes = yield* data(`gate-fix-w${k + 1}-${attempt}`, Schema.Array(Row), async () => {
            const t = await loadTracker(trackerPath)
            const out = []
            for (const g of failed) {
              const iss = await t.create({
                title: `FIX — gate wave ${k + 1} (${g.scope})`,
                spec_markdown: `## Mục tiêu\nGate wave ${k + 1} của ${id} trượt.\n\n## Đầu vào đã có\n${g.summary}\n\n## Phải sửa\n${g.findings.map((f) => `- ${f}`).join("\n")}\n\n## Tái hiện\nXem các lệnh ở mục Phải sửa.\n\n## Tiêu chí hoàn thành\nGate wave ${k + 1} pass.\n\n## Ràng buộc không được vi phạm\nTheo spec các task của wave.\n\n## Ngoài phạm vi\nWave sau.\n\nModel: strong`,
                state: "todo", // sinh từ một gate đỏ của chính epic này, không qua cổng người
                gate: "agent-ready",
                tier: "task",
                type: "bug",
                scope: [g.scope],
                parent: e.id,
              })
              for (const x of created[k + 1] ?? []) await t.block(iss.id, x.id)
              out.push({ key: `fix-w${k + 1}-${attempt}-${g.scope}`, id: iss.id, scope: g.scope })
            }
            return out
          })
          yield* act(`notify-gate-fix-w${k + 1}-${attempt}`, () => notifyOps(opsThread, `${id}: gate wave ${k + 1} trượt, tạo ${fixes.length} item FIX`))
          wave.push(...fixes)
        }
        yield* act(`notify-wave-${k + 1}`, () => notifyOps(opsThread, `${id}: wave ${k + 1}/${created.length} xong, gate pass.`))
      }

      // PR nhánh epic vào nhánh tích hợp — NGƯỜI merge.
      const prs = yield* data("epic-prs", Schema.Array(Schema.String), async () => {
        const t = await loadTracker(trackerPath)
        const out = []
        for (const scope of new Set(created.flat().map((x) => x.scope))) {
          const cfg = integrationConfig(repos[scope].path)
          const integration = cfg?.branches?.integration ?? "main"
          const branch = `${cfg?.branches?.feature_prefix ?? "feature/"}${id.toLowerCase()}`
          const url = shOk("gh", ["pr", "create", "--base", integration, "--head", branch, "--title", `${id} ${e.title.slice(0, 60)}`, "--body", `Epic ${id} — ${created.length} wave, gate pass.`], repos[scope].path)
            ?? shOk("gh", ["pr", "view", branch, "--json", "url", "-q", ".url"], repos[scope].path)
          if (url) out.push(url)
        }
        await t.comment(e.id, `## Hoàn thành (T3)\nMọi wave xong, gate pass. PR gộp vào nhánh tích hợp (owner merge):\n${out.map((u) => `- ${u}`).join("\n")}`)
        await t.setState(e.id, "review")
        return out
      })
      yield* act("notify-epic-done", () => notifyOps(opsThread, `${id}: epic xong, PR chờ owner merge: ${prs.join(" ")}`))
      return { prs }
    }),
)

// ---------------------------------------------------------------------------------------
// wavefront-classify — item này làm xong trong một PR, hay cần taskization?
// Model rẻ, CHỈ ĐỌC. epic → start `wavefront-epic` (plan vẫn chờ người). unsure → cổng người.
// ---------------------------------------------------------------------------------------
const CLASSIFIED = `${STATE_DIR}/classified.json`
const classify = T3.workflow(
  "wavefront-classify",
  { version: 1, payload: Schema.Struct({ item: Schema.String, dryRun: Schema.optional(Schema.Boolean) }) },
  (input: { item: string; dryRun?: boolean }) =>
    Effect.gen(function* () {
      const id = input.item.toUpperCase()
      const live = !input.dryRun
      const repos = yield* T3.step("repos", { returns: RepoMap }, repoMap())
      const trackerPath = yield* T3.step("tracker-module", { returns: Schema.String }, trackerModulePath())
      yield* T3.title(`${id} · classify`)
      yield* T3.tags(["wavefront", "classify", id.toLowerCase()])
      const i = yield* data("read", Schema.Struct({ id: Schema.String, title: Schema.String, spec: Schema.String, url: Schema.String, project: Schema.String, model: Schema.NullOr(ModelSelS) }), async () => {
        const t = await loadTracker(trackerPath)
        const x = await t.get(id)
        const scope = scopeOf(x, repos)
        const path = scope ? repos[scope].path : Object.values(repos)[0]?.path ?? process.cwd()
        return {
          id: x.id, title: x.title, spec: x.spec_markdown ?? "", url: x.url ?? "", project: path,
          model: (scope ? namedModel(integrationConfig(path), "classify_model", "cheap") : null) ?? null,
        }
      })
      if (i.url) yield* T3.subject(i.url)
      const v = yield* T3.agent("classify", {
        project: i.project,
        ...withModel(i.model ?? undefined),
        title: `${id} classify`,
        runtimeMode: "full-access",
        timeout: "20 minutes",
        quiet: "3 minutes",
        returns: Verdict,
        brief: `Dùng skill wavefront:classify để quyết định work item ${id} có cần taskization không. CHỈ ĐỌC: không sửa file, không commit, không ghi gì lên tracker.
# ${i.title}
${i.spec}
-----
- "task": làm xong trong MỘT PR, MỘT phạm vi (${Object.keys(repos).join(", ")}), spec đủ để code ngay.
- "epic": cần chia nhiều task/PR, nhiều phạm vi, có phụ thuộc thứ tự, hoặc spec ghi Model: plan / Size: L.
- "unsure": thiếu thông tin để quyết; nói rõ thiếu gì.
Được đọc code repo để ước lượng quy mô. ${RULES}
Trả về: verdict, reason (1–3 câu).`,
      })
      const { verdict, reason } = v.value
      // Kết quả lưu vào state để dispatch không phân loại lại item đó.
      yield* act("apply", async () => {
        if (!live) return null
        writeJson(CLASSIFIED, { ...readJson(CLASSIFIED, {}), [id]: verdict })
        const t = await loadTracker(trackerPath)
        if (verdict === "epic") await t.comment(i.id, `T3 classify: cần taskization — ${reason}\nĐã chuyển sang workflow epic; plan sẽ chờ owner duyệt.`)
        if (verdict === "unsure") {
          await t.setGate(i.id, "needs-human")
          await t.comment(i.id, `T3 chưa phân loại được ${id}. ${reason}\nĐặt tier task/epic rồi bỏ cổng needs-human.`)
        }
        return null
      })
      if (verdict === "epic" && live)
        yield* T3.step("start-epic", { returns: Schema.String }, T3.start(epic, { item: id }, { key: `epic:${id}` }).pipe(Effect.map((s: any) => String(s.runId ?? ""))))
      return { verdict, reason }
    }),
)

// ---------------------------------------------------------------------------------------
// wavefront-dispatch — một lượt nhận việc. Chế độ ở store `wavefront.dispatch.mode`:
//   dry   = quét, ghi lý do, KHÔNG khởi run nào (dùng khi chuyển từ ao sang t3)
//   live  = khởi run thật
//   pause = không làm gì (cách dừng dispatcher mà không xoá trigger)
// Nó KHÔNG mở cổng backlog → todo cho một item chưa qua tay người: chỉ nhấc một item đã
// mang cổng agent-ready và nằm ở backlog VÌ blocker, khi mọi blocker đã xong.
// ---------------------------------------------------------------------------------------
const dispatch = T3.workflow(
  "wavefront-dispatch",
  { version: 1, payload: T3.Tick, concurrency: 1, triggers: [T3.every("5 minutes")] },
  () =>
    Effect.gen(function* () {
      const mode = yield* T3.step("mode", { returns: Schema.String }, dispatchMode())
      if (mode === "pause") return yield* T3.skip("dispatch paused")
      const live = mode === "live"
      const repos = yield* T3.step("repos", { returns: RepoMap }, repoMap())
      const trackerPath = yield* T3.step("tracker-module", { returns: Schema.String }, trackerModulePath())
      const lintPath = yield* T3.step("spec-lint-module", { returns: Schema.String }, specLintPath())
      const opsThread = `${HOME}/.t3/wavefront-ops-thread`
      if (Object.keys(repos).length === 0) return yield* T3.skip("store wavefront.repos rỗng — xem seam 1 trong wavefront.ts")

      // Run đang mở, đếm RIÊNG TỪNG phạm vi qua tag (task gắn tag phạm vi ở bước claim).
      const open = yield* T3.step("open-runs", { returns: Schema.Struct({ tasks: Schema.Array(Schema.String), epics: Schema.Array(Schema.String), classify: Schema.Array(Schema.String), perScope: Schema.Record(Schema.String, Schema.Number) }) },
        Effect.gen(function* () {
          const titles = (rs: ReadonlyArray<any>) => rs.filter((r) => ["running", "waiting", "paused"].includes(r.status)).map((r) => String(r.title))
          const perScope: Record<string, number> = {}
          for (const scope of Object.keys(repos)) perScope[scope] = titles(yield* T3.runs({ workflow: "wavefront-task", tag: scope })).length
          return {
            tasks: titles(yield* T3.runs({ workflow: "wavefront-task" })),
            epics: titles(yield* T3.runs({ workflow: "wavefront-epic" })),
            classify: titles(yield* T3.runs({ workflow: "wavefront-classify" })),
            perScope,
          }
        }))

      const Picks = Schema.Struct({
        promoted: Schema.Array(Schema.String),
        tasks: Schema.Array(Schema.String),
        epics: Schema.Array(Schema.String),
        classify: Schema.Array(Schema.String),
        skipped: Schema.Record(Schema.String, Schema.String),
      })
      const picks = yield* data("scan", Picks, async () => {
        const t = await loadTracker(trackerPath)
        const items = await t.list(["backlog", "todo"])
        const has = (titles: ReadonlyArray<string>, i: Item) => titles.some((x) => x.startsWith(`${i.id} `))
        const classified: Record<string, string> = readJson(CLASSIFIED, {})

        // Nhấc backlog -> todo CHỈ khi item đã mang cổng agent-ready và nằm ở backlog vì blocker,
        // và mọi blocker đã xong. Một item ở backlog không có blocker thì KHÔNG bao giờ được nhấc:
        // cổng đó là của người (docs/PORTS.md §1.5).
        const promoted: string[] = []
        for (const i of items)
          if (i.state === "backlog" && (i.blocked_by ?? []).length > 0 && scanOk(i, "task", repos)) {
            if (live) {
              await t.setState(i.id, "todo")
              await t.comment(i.id, "Dispatcher T3: mọi blocker đã xong, chuyển todo.")
            }
            i.state = "todo"
            promoted.push(i.id)
          }

        const todo = items.filter((i) => i.state === "todo")
        const classifyPicks = todo.filter((i) => !classified[i.id] && needsClassify(i) && !has(open.classify, i) && !has(open.epics, i)).slice(0, 3)
        const epicPicks = todo.filter((i) => scanOk(i, "epic", repos) && !has(open.epics, i))
        const rank = (i: Item) => [i.rework ? 0 : i.type === "bug" ? 1 : 2, i.priority ?? 5].join("|")
        const candidates = todo
          .filter((i) => scanOk(i, "task", repos) && !has(open.tasks, i) && !has(open.epics, i) &&
            (classified[i.id] ? classified[i.id] === "task" : !needsClassify(i)))
          .sort((a, b) => (rank(a) < rank(b) ? -1 : 1))

        const fuse = ramFuse()
        // Chỗ trống của một phạm vi = limit pool code của nó trừ số run task đang mở của nó.
        // Khởi thêm run chỉ để nó xếp hàng trong pool thì chỉ làm `t3 workflow list` khó đọc.
        const room: Record<string, number> = {}
        for (const [scope, r] of Object.entries(repos)) {
          let limit = DEFAULT_POOLS.code
          try { limit = poolLimits(integrationConfig(r.path)).code } catch {}
          room[scope] = fuse ? 0 : Math.max(0, limit - (open.perScope[scope] ?? 0))
        }
        // Lint spec TRƯỚC khi nhận: giao một spec thiếu mục là giao một task sẽ chết giữa
        // đường. Lần đầu thấy thì comment một lần (ghi vào state để không spam mỗi 5 phút).
        const warned: Record<string, string> = readJson(`${STATE_DIR}/lint-warned.json`, {})
        const lintOk = async (i: Item) => {
          const bad = specProblems(lintPath, i.spec_markdown ?? "")
          if (bad.length === 0) return true
          if (live && !warned[i.id]) {
            await t.comment(i.id, `Dispatcher T3: spec thiếu/lỗi: ${bad.join("; ")} — chưa giao.`)
            warned[i.id] = new Date().toISOString()
            writeJson(`${STATE_DIR}/lint-warned.json`, warned)
          }
          return false
        }
        const taskPicks: string[] = []
        for (const i of candidates) {
          const scope = scopeOf(i, repos)!
          if (room[scope] <= 0) continue
          if (!(await lintOk(i))) continue
          room[scope]--
          taskPicks.push(i.id)
        }

        // Vì sao từng item todo KHÔNG được nhận. Ghi mỗi lượt, để một dispatch rảnh vẫn giải
        // thích được: file state + message của T3.skip (`t3 workflow show <run>`).
        const picked = new Set([...taskPicks, ...epicPicks.map((i) => i.id), ...classifyPicks.map((i) => i.id)])
        const why = (i: Item): string => {
          if (has(open.tasks, i) || has(open.epics, i) || has(open.classify, i)) return "đang có run"
          if (i.gate !== "agent-ready") return `cổng: ${i.gate}`
          const bl = openBlockers(i)
          if (bl.length > 0) return `bị chặn bởi ${bl.join(", ")}`
          if (i.tier === "task" && scopeOf(i, repos) === null) return "thiếu nhãn phạm vi (hoặc phạm vi của instance khác)"
          if (classified[i.id] && classified[i.id] !== "task") return `classify: ${classified[i.id]}`
          if (!classified[i.id] && needsClassify(i)) return "chờ classify"
          const bad = specProblems(lintPath, i.spec_markdown ?? "")
          if (bad.length > 0) return `lint: ${bad.join("; ")}`
          if (fuse) return `RAM fuse: ${fuse}`
          if (i.tier === "task" && (room[scopeOf(i, repos)!] ?? 0) <= 0) return "pool code của phạm vi đã đầy"
          return "không rõ"
        }
        const skipped: Record<string, string> = {}
        for (const i of todo) if (!picked.has(i.id)) skipped[i.id] = why(i)
        try { writeJson(`${STATE_DIR}/dispatch-last.json`, { at: new Date().toISOString(), mode, picked: [...picked], promoted, skipped }) } catch {}
        return { promoted, tasks: taskPicks, epics: epicPicks.map((i) => i.id), classify: classifyPicks.map((i) => i.id), skipped }
      })

      const n = picks.promoted.length + picks.tasks.length + picks.epics.length + picks.classify.length
      // T3.skip ẩn run khỏi `t3 workflow list` (hiện lại bằng `--status skipped`), nên lý do
      // phải nằm NGAY trong message của skip — nếu không, dispatch rảnh trông như chết.
      if (n === 0)
        return yield* T3.skip(`nothing to do: ${Object.entries(picks.skipped).map(([k, v]) => `${k} ${v}`).join(" | ") || "không có item todo"}`.slice(0, 900))
      if (!live) return { mode, ...picks }

      // attempt = số run task cũ của item + 1, để một rework có key mới (key trùng thì FAIL).
      for (const item of picks.tasks)
        yield* T3.step(`start-task-${item}`, { returns: Schema.String },
          Effect.gen(function* () {
            const prior = yield* T3.runs({ workflow: "wavefront-task", keyPrefix: `task:${item}:` })
            const attempt = prior.length + 1
            const started = yield* T3.start(task, { item, attempt }, { key: `task:${item}:${attempt}` })
            return String(started.runId ?? "")
          }))
      for (const item of picks.epics)
        yield* T3.step(`start-epic-${item}`, { returns: Schema.String }, T3.start(epic, { item }, { key: `epic:${item}` }).pipe(Effect.map((s: any) => String(s.runId ?? ""))))
      for (const item of picks.classify)
        yield* T3.step(`start-classify-${item}`, { returns: Schema.String }, T3.start(classify, { item }, { key: `classify:${item}` }).pipe(Effect.map((s: any) => String(s.runId ?? ""))))
      yield* act("notify", () => notifyOps(opsThread, `dispatch: bắt đầu ${[...picks.tasks, ...picks.epics].join(", ")}${picks.classify.length ? ` · phân loại ${picks.classify.join(", ")}` : ""}`))
      return { mode, ...picks }
    }),
)

// `T3.start`/`T3.invoke` nhận ĐỊNH NGHĨA, không nhận tên — nên cả bốn phải nằm cùng file này
// và cùng mảng export. Hai workflow trùng tên là lỗi `defined twice`.
export default [task, epic, classify, dispatch]
