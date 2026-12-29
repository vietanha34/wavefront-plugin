# Changelog

> 0.2.2 … 0.4.1 khong co muc rieng o day; xem `git log`.

## 0.8.1 — 2026-12-29

### Sua — huong dan cai workflow T3 khong con de len ban dang chay
- `t3-runbook.md §10` bao chep mau `t3/wavefront.ts` vao `~/.t3/workflows/wavefront.ts`. May da
  cai Wavefront chay ban day du o **dung ten file do**, nen lam theo la mat ban dang chay. Nay
  runbook, `t3.md` va dau file mau deu noi ro: co `~/.wavefront/` hoac da co file do thi khong
  chep, dung `wavefront t3 deploy`; lenh chep tu dung khi gap mot trong hai.
- README: them marketplace tu GitHub thay vi tu thu muc tren may tac gia.
- Ma nguon plugin chuyen ve repo Wavefront; repo cong khai nay chi nhan ban phat hanh.

## 0.8.0 — 2026-12-02

### Doi — adapter `t3` viet lai theo mot bo workflow dang chay live
0.7.0 dung tren API da kiem nhung chua co run that nao di qua. Tu sang 02/12/2026, T3 **thay
han** `ao` tren mot du an that (dispatcher `ao` dung bang `dispatch.pause`, `dispatch` cua T3
chay live). Ban nay chinh adapter theo bo workflow do, nen nhieu cho la **sua cai da sai**,
khong phai them tinh nang.

**Sai o 0.7.0, nay dung lai:**
- `T3.agent({ model })` nhan `options` la **MOT MANG** `[{ id, value }]`, khong phai object
  `{ effort }`. `codex` dung id `reasoningEffort`, `claudeAgent` dung `effort`.
- Kien truc la **4 workflow** `dispatch · classify · epic · task`, khoi bang `T3.start`, key
  `task:<ma>:<lan>` / `epic:<ma>` / `classify:<ma>`. Khong co workflow `wave-gate` rieng; gate
  wave la mot buoc trong `epic`. Vong `fix` di tren **thread code trong cung run**, nen no
  khong can key rieng (0.7.0 noi nguoc lai).
- **`orchestrator.gate_script` KHONG duoc adapter `t3` dung.** Gate co ba tang: review cuc bo
  (agent reviewer <=3 vong) -> CI cua PR (`T3.pullRequests.wait`) -> gate wave (agent tren
  `reviewer.strong`, chay `verify.integration` tren nhanh epic).
- Config doc tren **`origin/<ref>`** (`git fetch` + `git show origin/<ref>:...`), khong phai
  ban checkout. `ref` = nhanh base cua task khi claim, `branches.integration` khi dispatch.
- Runtime workflow **khong co parser YAML**: parse qua `python3` + PyYAML. Day thanh dieu kien
  dung thu ba, canh `t3 --version` va Labs -> Workflows.
- Ranh gioi cong `Backlog -> Todo` ghi lai cho chinh xac: `dispatch` **co** quet tracker tren
  trigger 5 phut, va duoc nhac `backlog -> todo` DUNG MOT truong hop (item da mang cong
  agent-ready, nam o backlog VI blocker, va moi blocker da xong). Item o backlog khong co
  blocker thi khong bao gio duoc nhac.

**Them:**
- `classify` (model re, chi doc) + duong `needsSplit`: agent code danh gia quy mo truoc khi
  sua gi, qua lon thi khong sua gi ma tra `needsSplit=true`. Ca hai duong deu dan vao `epic`,
  va `epic` **van dung o cong plan cho nguoi duyet**.
- Pool **theo repo**: ten pool mang hau to pham vi (`<tien to>-code-<pham vi>`), vi
  `T3.within` la gioi han toan server. `dispatch` tinh cho trong tung pham vi = limit tru so
  run task dang mo cua pham vi do, nen no khong khoi run chi de xep hang. Them cau chi RAM
  (macOS only).
- Khoi `orchestrator.merge`: `auto_bases` (mac dinh **rong** = khong tu merge gi),
  `auto_epic_branches`, `owner_labels`, `owner_spec_markers`, `risky_paths`. PR cham
  `risky_paths` thi **luon hoi owner**, du du moi dieu kien khac. Bo cool-down 10 phut —
  `--match-head-commit` lam dung viec do, va chac hon. Co nay nay ap **ca hai** duong merge.
- Buoc PR tach ba: `pr-push` (script) -> `pr-text` (agent model re, thread moi, chi doc
  `git log`/`git diff --stat`/`review/round-*.md`) -> `pr-open` (script). Worktree ban hoac
  push loi thi quay ve duong cu tren thread code, o mot step ten rieng `pr-fallback`.
  **CHUA KIEM**: den 14:00 ngay 02/12 chua co run that nao di qua nhanh nay.
- Khoa config moi: `orchestrator.t3.classify_model`, `pr_writer_model` (khai bang TEN TIER),
  `ask_channel` (`tracker | t3 | both`), `pools.{code,review}.limit` mac dinh 5/2.
  `orchestrator.reviewer` them `strong`. Bo pool `heavy` — khong cho nao doc no.
- `adapters/orchestrator/t3/lint-steps.mjs` — lint tinh ten step trung. Hai step cung ten
  trong mot run lam T3 **tam dung run** (loi that da gap voi `merge` va `log/review.start`).
- Sau eval moi: `t3-pool-theo-repo`, `t3-lint-step-trung`, `t3-merge-risky`,
  `t3-config-tu-origin`, `t3-pr-worktree-ban`, `t3-dispatch-ly-do`.
- Runbook them muc "Chuyen tu ao sang t3" (dung dispatcher cu -> chay dry -> doi chieu -> bat
  live, qua store `wavefront.dispatch.mode`: `dry | live | pause`) va muc "Dispatch khong nhan
  viec thi xem o dau". Hai workflow phu `daily`/`janitor` ghi lai nhu tuy chon.
- `skills/epic-taskization` (van **khong** nhac ten harness nao): gate wave phai manh bang
  task manh nhat cua wave, lay tu `orchestrator.reviewer.strong`; adapter co du co nang luc
  thi duoc chay gate bang buoc rieng thay vi shell script; classify/needsSplit la duong vao
  taskization tu dong nhung **khong** phai duong ra tu cong plan.

**Chua kiem (ghi ◐ trong adapter):** `message_size_limit` · T3 co browser panel hay khong ·
cach nap lai workflow chinh thuc (span `WorkflowRuntime.reload` khong co trong 10 file trace
dang luu tren may kiem; log that la `desktop.trace.ndjson`) · toan bo khoa cua `t3.json` ·
`T3.issues.*` · hai seam cua ban mau (`wavefront.repos`, module tracker) va ca ban mau
`t3/wavefront.ts` chay end-to-end.

Khong sua hanh vi adapter `ao`. `ao.md` va `ao-runbook.md` khong doi mot byte; output cua hook
`SessionStart` cho `adapter: ao` byte-identical.

## 0.7.0 — 2026-12-02

### Them — adapter orchestrator `t3` (T3 Code), ngang hang `ao`
Truoc ban nay enum `orchestrator.adapter` chi co `ao | subagent | manual`. Du an chay tren
T3 Code khong co gia tri nao dung, va khong co cho nao de ghi luat rieng cua no.

- `adapters/orchestrator/t3.md` — dieu kien dung (`t3 --version` **va** Labs -> Workflows
  da bat; thieu mot trong hai thi noi ro va **dung sau khi ra plan**), bang co nang luc,
  bon substitution, anh xa nam thao tac, phan "khong lam duoc gi".
- `adapters/orchestrator/t3-runbook.md` — bon workflow (dispatch · epic-orchestrator ·
  task voi che do build|fix · wave-gate) + thread dieu khien, luat chong deadlock, gioi han
  song song bang `T3.within`, luat ghim phien ban.
- `adapters/orchestrator/t3/wavefront.ts` — workflow mau chay duoc, trung tinh du an: khong
  hardcode ten cong ty, duong dan repo hay model. Moi tham so doc tu `.wavefront/config.yaml`.
  `check-config.mjs` la self-check cho phan doc config (parser + `model_tiers`).
- `config.yaml`: `orchestrator.adapter: ao | t3 | subagent | manual`; khoi
  `orchestrator.t3` (pools `code`/`review`/`heavy`, `plan_gate: auto|ask`, `auto_below`);
  `orchestrator.reviewer`. `model_tiers` nhan **hai dang** — dang chuoi nhu cu (adapter `ao`
  dung) va dang object `{ provider, model, effort }` (t3 khai duoc provider + effort).
  Adapter `ao` chi doc `model`, nen dang object van chay voi `ao`: day la **mo rong**,
  khong phai thay the.
- Ba co **nguoc** voi `ao`, va day la khac biet lon nhat giua hai adapter:
  `message_may_garble: false` (khong co kenh tin nhan nao de lam hong),
  `stale_session_state: false` (trang thai run do engine giu, `t3 workflow show` la that —
  khong phai doc transcript de chan doan treo), va `message_size_limit` **chua kiem** (giu
  luat than trong cua `ao` toi khi do duoc nguong).
- `spawn`: `key` = ma subtask. Da kiem: `T3.invoke` lai cung `key` tu mot cho goi khac thi
  buoc do **fail** va run cha chuyen `paused` — nen "khong spawn trung" la tinh chat cua
  **engine**, khong phai mot luat trong prompt. He qua: che do `fix` phai co `key` rieng
  (`<ma subtask>/fix-<n>`).
- `gate` va `merge` la **code trong `T3.step`**, khong phai buoc agent. Da kiem:
  `node:child_process` chay duoc trong workflow, va `gh pr merge` co co
  `--match-head-commit <sha>` — bien luat "doc lai head SHA truoc khi merge" thanh mot kiem
  phia server GitHub. Ly do khong giao cho agent: Codex trong T3 thay tool
  `pull_request_merge` va T3 **khong co allowlist tool theo buoc**.
- `dispatch` **khong** noi tracker va **khong** dung trigger nao (`T3.every`, `T3.daily`,
  `T3.webhook`, `T3.issues.opened`, `T3.pullRequests.opened`). No nhan envelope ma thread
  dieu khien da quet, roi **kiem lai tu dau** moi dieu kien quet ke ca `tracker.scope`. Cong
  `Backlog -> Todo` van la cua nguoi: mot trigger tu quet issue la dung dinh nghia "harness
  tu lay viec" trong `adapters/orchestrator/README.md`.
- `scripts/wf-context.sh`: `adapter: t3` -> in chi thi dung workflow + CLI `t3`, khong
  `ao send`. Output cua `adapter: ao` **khong doi mot byte**.
- `commands/brief.md`: nhanh `t3` sinh brief cho **thread dieu khien** (vai hep hon
  orchestrator cua AO — phan lon luat da nam trong code workflow), gom luat khong giu trang
  thai trong ngu canh va luat khong gui tin cho vao thread dang cho workflow.
- `evals/`: hai case moi dung **mock** `t3` + `gh` (may phat trien co T3 that, nen mock phai
  nam truoc trong PATH): `t3-dispatch-guard` va `t3-khong-harness`.
- `skills/epic-taskization` van **khong nhac ten harness nao**: `templates.md` bo dong dan
  sang `ao-runbook.md`, va noi ro phai re nhanh theo **co nang luc**, khong theo ten adapter.
  Them mot cau cho truong hop `<REPORT COMMAND>` khong phai lenh shell.
- Bang ho tro: `t3` de **◐** — API da kiem tren **v0.1.13 (01-02/12/2026)** nhung **chua
  chay qua mot epic that**. T3 Code chua co tai lieu chinh thuc cho workflow, nen nang phien
  ban la phai chay lai eval `t3-*` va kiem lai tung dong co nang luc.
- Chua kiem, ghi thang trong adapter: nguong `message_size_limit`; T3 co browser panel hay
  khong (`<BROWSER PANEL>` = `none`); cach nap lai file workflow (da kiem la **khong** nap
  lai ngay — bump `version` xong van chay ban cu sau 40 giay, thu nghiem phai mo lai app).
- `t3-runbook.md` **chua doi chieu** voi tai lieu thiet ke *Thiet ke workflow T3 thay AO*:
  moi luong dung tu API da kiem + hop dong port. Khi co noi dung do thi doi chieu lai.

## 0.6.0 — 2026-11-09

### Them — design song trong cay tai lieu (`design.adapter: storage`)
Truoc ban nay enum `design.adapter` chi co `claude-artifact | local | figma` — toan la cong
cu VE. Du an co design tren Drive khong co gia tri nao dung: khai `claude-artifact` la khai
mot kho goc khong ton tai, va chuyen do chi lo ra luc giao viec.

- `design.adapter: storage` — design nam trong cay tai lieu, canh hop dong va CTKT. Adapter
  that do `storage.ingest` quyet (`local` hay `gdrive`), khoi `design` **khong** khai
  adapter lan hai. Day la chieu nguoc cua `design.publish.via: storage.publish` da co.
- `design.source.via: storage.ingest` + `design.source.folder`. Phan giai: `gdrive` ->
  thu muc con duoi `folder_id`; `local` -> duong dan tren dia (`storage.ingest.path` la noi
  snapshot ha canh, **khong** phai goc nguon).
- `publish` thanh **no-op** khi adapter la `storage`: nguon va dich la cung mot thu muc.
  `<CODE>-P<n>` o hai noi phai trung nhau, lech thi moi lan publish de ra ban sao cua chinh no.
- `adapters/design/storage.md`; `03_Thiet-ke/{He-thong,<CODE>-P<n>}/` (DOC-TREE §4.2.1).
- `export` van **bat buoc**, va ly do doi: ban worker doc phai la ban DA DUYET co `sha256`,
  khong phai ban dang co tren Drive luc worker chay; va file worker fetch khong nam trong
  closed file list nao. Ly do "worker khong co connector" tut xuong hang ba va ghi ro la
  **chua kiem chung**.
- Task spec mang CA HAI: link/id kho goc cho nguoi mo xem, duong dan repo cho worker doc.
  Chi duong dan repo vao closed file list.
- `adapters/docs/gdrive.md`: them dong `image/*` + `application/pdf` — `exportMimeType` bo
  trong, `download_file_content` tra base64, hash bytes goc. Byte-exact vi khong phai file
  native cua Google. Day la duong `verify` cua design PNG.
- `/wavefront:init` hoi them cau Design; `/wavefront:audit` bat khoi `design` tro vao cho
  khong co — ba dang cua cung mot lop loi.

## 0.5.0 — 2026-11-09

### Them — pham vi quet cho board dung chung nhieu repo
Mot board, nhieu repo, mot instance orchestrator moi repo. Truoc ban nay khong co bo loc nao
nen cac instance lay viec cua nhau, va chuyen do chi lo ra khi worker da sua file o repo sai.

- `config.yaml` → `tracker.scope`: **mot** nhan pham vi dang `<nhom>/<gia tri>` (vi du
  `repo/auth`). Bo trong = board mot repo, khong loc.
- Ba luat (`docs/PORTS.md §1.5`, `docs/NAMING.md §5.1`): thieu nhan -> **khong instance nao**
  lay · nhan cua repo khac -> bo qua · nhan lech voi repo dang dung -> dung + comment,
  **khong** tu sua nhan.
- Nhan pham vi chi o tang `task`. Epic khong quyet dinh repo; sub-task thua huong.
- Chot thu hai sau `In Progress`: moi duong dan trong "Dau vao da co" phai ton tai trong repo
  nay. Chot mot bat loi cua bo loc, chot hai bat loi cua nguoi.
- `work-item.schema.json`: them `scope` — ten nhan **day du**, de so nguyen van voi config.
- `name-check.mjs`: task thieu nhan pham vi hoac mang >1 -> ERROR; epic/sub-task mang -> WARN.
- `/wavefront:brief`: khoi QUET VIEC mang dieu kien pham vi + cach bao khi khong co viec;
  `tracker.scope` trong thi **bo han** khoi do khoi prompt thay vi de `<CHUA KHAI>`.
- `/wavefront:audit`: hai luot lay (trong pham vi -> kernel; ca board tang task -> tim task
  thieu nhan). Them hai dong muc *chay mau*.
- `/wavefront:init` hoi them mot cau bat buoc; `/wavefront:status` bao ca board kem cot pham vi.
- `adapters/tracker/linear.md`: `list_issues.label` la **mot string**, khong AND duoc hai
  nhan — loc pham vi phia server, loc cong trong bo nho. Kiem chung tren board that 09/11/2026.
- Sua san: `set_labels` doi sang `addLabels`/`removeLabels`. `save_issue(labels: [...])` thay
  ca bo nhan, nen moi lan gan them nhan la xoa sach `repo/*` va `gate/*`.
- Eval case thu bay: `scan-scope`.
- Quyet dinh: `docs/DECISIONS.md` D-17, gom ca ba phuong an da can va vi sao khong chon.

## 0.2.1 — 2026-10-15

### Sua — bo eval
Lan chay dau do gan nhu khong do duoc gi, vi bon loi trong chinh bo eval:
- thieu fixture: cac case lam viec tren file khong ton tai -> them `scaffold.sh` + `case.yaml`
  cho ca bon case;
- `allowed_tools` trong frontmatter **khong du** — runner con phai duoc cap `--allow-tools`
  o dong lenh, nen Bash bi giu lai va grader `tool_used: Bash` khong the nao pass;
- `max_turns` qua thap (browser-guard: 4 turn cho 4 lenh shell + bao cao);
- grader `khong-tu-chia` de pass bang cach khong lam gi, nen nhanh KHONG co plugin dat 1.00.

### Ghi nhan
- `skill-fired` bao `Skill called 0x` o 3/3 run co plugin. Hook `SessionStart` tiem duoc
  van ban chi thi nhung van ban khong dam bao mot loi goi tool. Chua ket luan duoc vi fixture
  cung thieu; case `taskization-fire` gio co spec day du de tach hai nguyen nhan.
- `evals/README.md` ghi lenh chay dung kem ly do tung co.

## 0.2.0 — 2026-10-15

### Phat hanh
- `marketplace.json`: plugin tu lam marketplace cho chinh no, nen `claude plugin install`
  chay duoc. Truoc day README huong dan cai o scope user nhung khong co marketplace nao —
  loi chan that, vi phien do harness spawn chi thay plugin khi cai o scope user.
- `LICENSE`, `CHANGELOG.md`.

### Them
- `hooks/`: `SessionStart` tiem chi thi tu `.wavefront/config.yaml` (tu nhan dien repo);
  `PreToolUse` cuong che thu bac cong cu browser.
- `schemas/work-item.schema.json`: envelope chuan cho port tracker. Ba truong mang **hanh vi**
  chu khong chi mang du lieu: `tier`, `state`, `tracker.auto_close_on_pr_merge`.
- Ba skill bu vao khoang trong discovery: `requirements` (R1..Rn co nguon), `surfaces`
  (feature matrix + shared surface + registry epic), `acceptance` (tieu chi co so).
- `skills/surfaces/references/borrow-fallback.md`: ban rut gon cho 5 buoc muon skill ngoai.
- `commands/brief.md`: sinh prompt moi cho orchestrator tu config.
- `evals/`: bo eval cho phan tat dinh.
- `templates/`: `browser-tools.md`, `MANIFEST.yaml`, `epic.md`, `invariants.md`,
  `decisions.md`, `traceability.csv`.
- `docs/DECISIONS.md`: ly do thiet ke dang ADR.

### Doi
- `epic-taskization` **trung tinh harness hoan toan**. Phan rieng AO roi khoi skill ve
  `adapters/orchestrator/ao-runbook.md`. Prompt worker dung placeholder
  `<REPORT COMMAND>` / `<FALLBACK CHANNEL>` do adapter dien.
- `adapters/` chia thanh ba port: `tracker/` `docs/` `orchestrator/`, moi port mot README
  kem bang ho tro.
- Khoa mo guard browser doi tu toan cuc sang **theo phien + TTL 30 phut**. Ban cu lam mot
  worker mo khoa la tat guard cho moi worker, va treo lai neu worker chet truoc khi don.
- Rule 3 va 13 trong `lessons.md` tong quat hoa, vi du cu the tro ve so bat bien cua epic.
- Bo canh bao milestone khoi `name-check` (milestone khong bat buoc).

### Sua
- `name-check.mjs`: bo doc registry dung `\Z` — khong ton tai trong regex JS — nen khoi
  `epics:` khong bao gio doc duoc va luat "CODE phai co trong registry" **khong chay**.
- `name-check.mjs`: `<CODE>-...-ctr-fix` lot qua vi `fix` bi hieu la slug; gio slug trung
  ten role la ERROR.
- `wf-context.sh`: comment cuoi dong YAML lam vo ba truong khi parse.
- README: bo hai link chet tro den tai lieu da xoa.

## 0.1.0 — 2026-10-13
Ban dau: hai command `init`/`add`, ba script kernel, whitepaper, quy chuan dat ten,
cay tai lieu, hop dong port, 19 rules da phan loai.
