#!/usr/bin/env node
// Self-check cho phần ĐỌC CONFIG của `wavefront.ts`: `modelOf` (hai dạng khai model), bảng
// tier, tên pool theo phạm vi. Chạy: `node adapters/orchestrator/t3/check-config.mjs`
//
// Vì sao không phải một module riêng rồi import: bốn workflow buộc phải nằm CÙNG một file
// (`T3.start` nhận định nghĩa, không nhận tên), nên các helper thuần không tách ra được.
// File này cắt đúng khối helper thuần từ `wavefront.ts`, bỏ annotation TypeScript, rồi chạy
// nó. Khối đó đổi hình dạng thì script này báo lỗi chứ không im lặng pass.
//
// KHÔNG kiểm: phần cần một server T3 hoặc một repo git thật (`readConfig` dùng `git show` +
// python3/PyYAML, mọi bước `T3.*`). Lint tên step: `lint-steps.mjs`.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import assert from "node:assert/strict"

const here = dirname(fileURLToPath(import.meta.url))
const src = readFileSync(join(here, "wavefront.ts"), "utf8")

const start = src.indexOf("const str = ")
const end = src.indexOf("const verifyText = ")
assert.ok(start > 0 && end > start, "không tìm được khối helper thuần trong wavefront.ts (const str … const verifyText)")

// Hằng số mà khối helper dùng tới nhưng khai ở trên nó, lấy nguyên dòng từ cùng file —
// không chép lại số vào đây.
const constLine = (name) => {
  const m = src.match(new RegExp(`^const ${name} = .*$`, "m"))
  assert.ok(m, `không tìm được \`const ${name}\` trong wavefront.ts`)
  return m[0]
}

const pure = [constLine("DEFAULT_POOLS"), src.slice(start, end)].join("\n")
  .replace(/\(v: unknown\): string \| undefined =>/g, "(v) =>")
  .replace(/\(entry: unknown\): ModelSel \| undefined =>/g, "(entry) =>")
  .replace(/ as Record<string, unknown>/g, "")
  .replace(/\(cfg: any, tier: string\)/g, "(cfg, tier)")
  .replace(/\(cfg: any, key: string, fallbackTier: string\)/g, "(cfg, key, fallbackTier)")
  .replace(/\(m: ModelSel \| undefined\)/g, "(m)")
  .replace(/\(cfg: any\)/g, "(cfg)")
  .replace(/\(scope: string\)/g, "(scope)")
assert.ok(!/: *(unknown|ModelSel|any|string)\b/.test(pure.replace(/"[^"]*"/g, "")), `còn annotation TypeScript chưa bỏ:\n${pure}`)

const { str, modelOf, tierModel, reviewerModel, namedModel, withModel, poolLimits, poolKey, codePool, reviewPool } =
  new Function(`${pure}\nreturn { str, modelOf, tierModel, reviewerModel, namedModel, withModel, poolLimits, poolKey, codePool, reviewPool }`)()

// --- str: placeholder của template không phải một giá trị
assert.equal(str("dev"), "dev")
assert.equal(str("  dev  "), "dev")
assert.equal(str("<slug>"), undefined, "`<slug>` còn trong template = chưa khai")
assert.equal(str(""), undefined)
assert.equal(str("null"), undefined)
assert.equal(str(null), undefined)
assert.equal(str(42), undefined)

// --- modelOf dạng OBJECT: provider + effort. Option của T3 là MỘT MẢNG {id,value}.
assert.deepEqual(modelOf({ provider: "claudeAgent", model: "claude-opus-5-5", effort: "high" }), {
  instanceId: "claudeAgent",
  model: "claude-opus-5-5",
  options: [{ id: "effort", value: "high" }],
})
// codex dùng id `reasoningEffort`, không phải `effort`.
assert.deepEqual(modelOf({ provider: "codex", model: "gpt-6.1-sol", effort: "medium" }), {
  instanceId: "codex",
  model: "gpt-6.1-sol",
  options: [{ id: "reasoningEffort", value: "medium" }],
})
// thiếu provider -> claudeAgent; thiếu effort -> không có options
assert.deepEqual(modelOf({ model: "claude-haiku-5-5" }), { instanceId: "claudeAgent", model: "claude-haiku-5-5" })

// --- modelOf dạng CHUỖI (dạng adapter `ao` dùng) vẫn phải đọc được
assert.deepEqual(modelOf("claude-sonnet-5-5"), { instanceId: "claudeAgent", model: "claude-sonnet-5-5" })

// --- chưa khai = undefined = KHÔNG truyền `model`, dùng mặc định của project
assert.equal(modelOf(null), undefined)
assert.equal(modelOf(undefined), undefined)
assert.equal(modelOf(""), undefined)
assert.equal(modelOf({ provider: "codex" }), undefined, "object không có `model` = chưa khai")
assert.equal(modelOf({ model: "<slug>" }), undefined, "placeholder = chưa khai")
assert.deepEqual(withModel(undefined), {}, "`model: undefined` phải BỎ HẲN khỏi options của T3.agent")
assert.deepEqual(withModel({ instanceId: "codex", model: "x" }), { model: { instanceId: "codex", model: "x" } })

// --- một config thật: hai dạng cùng tồn tại trong một file
const cfg = {
  orchestrator: {
    adapter: "t3",
    model_tiers: {
      cheap: "claude-sonnet-5-5", // dạng chuỗi
      default: { provider: "claudeAgent", model: "claude-opus-5-5", effort: "medium" }, // dạng object
      strong: null, // chưa khai
    },
    reviewer: { default: { provider: "codex", model: "gpt-6.1-sol" }, strong: { provider: "codex", model: "gpt-6.1-sol" } },
    t3: { pools: { code: { limit: 3 }, review: { limit: 1 } }, classify_model: "cheap", pr_writer_model: "cheap" },
  },
}
assert.deepEqual(tierModel(cfg, "cheap"), { instanceId: "claudeAgent", model: "claude-sonnet-5-5" })
assert.equal(tierModel(cfg, "default").options[0].value, "medium")
assert.equal(tierModel(cfg, "strong"), undefined)
assert.equal(tierModel(cfg, "khong-co"), undefined)
assert.equal(reviewerModel(cfg, "strong").model, "gpt-6.1-sol")
assert.equal(reviewerModel(cfg, "khong-co"), undefined)
// classify_model / pr_writer_model khai bằng TÊN TIER, tra lại qua model_tiers
assert.deepEqual(namedModel(cfg, "classify_model", "cheap"), { instanceId: "claudeAgent", model: "claude-sonnet-5-5" })
assert.deepEqual(namedModel({}, "classify_model", "cheap"), undefined, "config rỗng: không bịa model")

// --- pool: giới hạn của repo, mặc định 5/2, và tên pool PHẢI mang hậu tố phạm vi
assert.deepEqual(poolLimits(cfg), { code: 3, review: 1 })
assert.deepEqual(poolLimits({}), { code: 5, review: 2 }, "mặc định code 5 / review 2")
assert.deepEqual(poolLimits({ orchestrator: { t3: { pools: { code: { limit: 0 } } } } }), { code: 5, review: 2 }, "limit 0 = chưa khai, không phải chặn hết")
// Giá trị phạm vi là TÊN NHÃN ĐẦY ĐỦ, nên nó mang dấu `/` — tên pool phải làm sạch.
assert.equal(codePool("repo/auth"), "wavefront-code-repo-auth")
assert.equal(reviewPool("repo/auth"), "wavefront-review-repo-auth")
assert.equal(poolKey("repo/auth"), "repo-auth")
assert.equal(poolKey("Nhom/Gia Tri"), "nhom-gia-tri")
assert.notEqual(codePool("repo/auth"), codePool("repo/studio"), "pool của T3 dùng chung toàn server: thiếu hậu tố phạm vi là hai repo tranh nhau một pool")
// Làm sạch vẫn phải là song ánh: hai phạm vi khác nhau không được gộp vào một pool.
assert.notEqual(poolKey("repo/auth"), poolKey("repo-auth-x"))
assert.notEqual(poolKey("a/b"), poolKey("a/c"))

console.log("OK · modelOf (chuỗi + object + placeholder) · tier · reviewer · classify/pr_writer · pool theo phạm vi")
