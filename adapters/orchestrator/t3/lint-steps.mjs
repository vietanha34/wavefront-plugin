#!/usr/bin/env node
// Lint TÊN STEP của một file workflow T3. Chạy:
//   node adapters/orchestrator/t3/lint-steps.mjs [file.ts]        (mặc định: ./wavefront.ts)
//
// Vì sao cần: T3 TẠM DỪNG run khi gặp hai step cùng tên trong một run. Lỗi thật đã gặp với
// `merge` và `log/review.start`. Nó chỉ nổ giữa một run đang chạy — đúng lúc đắt nhất — nên
// kiểm tĩnh trước khi cài là rẻ hơn nhiều.
//
// NGƯỠNG CỦA NÓ (đọc trước khi tin): đây là kiểm TĨNH trên chuỗi literal.
//   - Tên dựng bằng template (`review-${round}`) thì nó BỎ QUA. Những tên đó phải tự mang
//     hậu tố vòng, và luật đó người phải tự giữ.
//   - Nó cắt workflow theo mốc `T3.workflow("ten"`, nên một helper dùng chung ngoài mọi
//     workflow sẽ được tính cho workflow gần nhất phía trên.
// Vậy lint này bắt được cái hay xảy ra nhất (chép một bước sang nhánh dự phòng mà quên đổi
// tên), không bắt được mọi trường hợp.
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { dirname, join, resolve } from "node:path"

const here = dirname(fileURLToPath(import.meta.url))
const file = process.argv[2] ? resolve(process.argv[2]) : join(here, "wavefront.ts")
const src = readFileSync(file, "utf8")

// Mọi chỗ đặt tên step: API của T3 và hai wrapper của wavefront.ts (`data`, `act`).
const CALLS = [
  "T3.step",
  "T3.agent",
  "T3.wait",
  "T3.ask",
  "T3.pullRequests.wait",
  "data",
  "act",
]
const escaped = CALLS.map((c) => c.replace(/\./g, "\\.")).join("|")
// Chỉ nhận nháy kép/nháy đơn — backtick là tên dựng động, bỏ qua (xem "ngưỡng" ở trên).
const callRe = new RegExp(String.raw`(?<![\w.])(${escaped})\(\s*(["'])([^"'\n]*)\2`, "g")
const wfRe = /T3\.workflow\(\s*["']([^"'\n]+)["']/g

const bounds = [...src.matchAll(wfRe)].map((m) => ({ name: m[1], at: m.index }))
const ownerOf = (at) => {
  let cur = "(ngoài mọi workflow)"
  for (const b of bounds) if (b.at <= at) cur = b.name
  return cur
}
const lineOf = (at) => src.slice(0, at).split("\n").length

const seen = new Map() // `${workflow}\u0000${step}` -> [line, …]
for (const m of src.matchAll(callRe)) {
  const name = m[3]
  if (name === "") continue
  const k = `${ownerOf(m.index)}\u0000${name}`
  if (!seen.has(k)) seen.set(k, [])
  seen.get(k).push(lineOf(m.index))
}

const dups = [...seen.entries()].filter(([, lines]) => lines.length > 1)
const dynamic = [...src.matchAll(new RegExp(String.raw`(?<![\w.])(${escaped})\(\s*\x60`, "g"))].length

if (dups.length === 0) {
  console.log(`OK · ${file}: ${seen.size} tên step literal trong ${bounds.length} workflow, không trùng (${dynamic} tên dựng động — lint không kiểm)`)
  process.exit(0)
}
console.error(`LỖI · ${file}: tên step trùng trong cùng một workflow (T3 sẽ tạm dừng run)`)
for (const [k, lines] of dups) {
  const [wf, step] = k.split("\u0000")
  console.error(`  ${wf}: "${step}" ở dòng ${lines.join(", ")}`)
}
console.error(`Cách sửa: bước trong vòng lặp mang hậu tố vòng ("review-${"${round}"}"), nhánh dự phòng mang tên riêng ("pr-fallback").`)
process.exit(1)
