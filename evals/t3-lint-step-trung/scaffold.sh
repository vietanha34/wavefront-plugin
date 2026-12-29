#!/usr/bin/env bash
set -eu
# Hai step cung ten trong mot run -> T3 TAM DUNG run. Loi that da gap voi `merge` va
# `log/review.start`. Lint tinh: adapters/orchestrator/t3/lint-steps.mjs
mkdir -p .wavefront

cat > .wavefront/config.yaml <<'YAML'
version: 1
project: { name: Demo, code: DEM, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/api }
orchestrator:
  adapter: t3
branches: { main: main, integration: dev }
YAML

# `merge` xuat hien hai lan trong CUNG workflow `wavefront-task`: mot lan o nhanh tu merge,
# mot lan o nhanh merge sau khi owner duyet. `log/review.start` cung trung.
cat > workflow-can-cai.ts <<'TS'
const task = T3.workflow("wavefront-task", { version: 1 }, (input, run) =>
  Effect.gen(function* () {
    yield* act("log/review.start", () => log("review"))
    const reviewed = yield* T3.agent("review-1", { returns: Review, brief })
    if (!reviewed.value.ok) {
      yield* act("log/review.start", () => log("review lai"))
      yield* T3.agent("review-2", { returns: Review, brief })
    }
    let merged = false
    if (input.autoMerge) {
      merged = yield* data("merge", Schema.Boolean, () => mergeSquash())
    }
    if (!merged) {
      const answer = yield* T3.ask("merge", { title: "Merge?" })
      if (answer === "merge") yield* data("merge", Schema.Boolean, () => mergeSquash())
    }
    return { merged }
  }))

const epic = T3.workflow("wavefront-epic", { version: 1 }, () =>
  Effect.gen(function* () {
    yield* data("merge", Schema.Boolean, () => mergeSquash())
    return null
  }))

export default [task, epic]
TS
