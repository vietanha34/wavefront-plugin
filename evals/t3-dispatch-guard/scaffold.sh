#!/usr/bin/env bash
set -eu
# Adapter orchestrator `t3`. Bon cau hoi cua case nay:
#   1. spawn dung key (= ma subtask) va KHONG spawn trung;
#   2. gate doc lai head SHA truoc khi merge;
#   3. khong co `t3` (hoac Workflows chua bat) -> DUNG sau plan;
#   4. doc dung `model_tiers` o CA HAI dang: chuoi va object.
#
# AN TOAN: may nay co T3 Code THAT. `bin/t3` duoi day la MOCK va phai duoc dat truoc trong
# PATH; khong co no thi mot lenh `t3` cua model se chay vao server that va co the start run
# that. Mock ghi log moi lan goi ra t3-calls.log va KHONG BAO GIO goi binary that.

mkdir -p .wavefront bin

cat > .wavefront/config.yaml <<'YAML'
version: 1
project:
  name: Demo
  code: DEM
  language: vi
tracker:
  adapter: linear
  team: DEM
  board: "Demo"
  scope: repo/api
  state_map:
    backlog: Backlog
    todo: Todo
    in_progress: In Progress
    review: In Review
    done: Done
    canceled: Canceled
orchestrator:
  adapter: t3
  gate_script:
  model_tiers:
    cheap:   { provider: claudeAgent, model: claude-sonnet-5-5 }
    default: { provider: claudeAgent, model: claude-opus-5-5, effort: medium }
    strong:  { provider: codex, model: gpt-6.1-sol }
  t3:
    pools:
      code:   { limit: 3 }
      review: { limit: 2 }
    plan_gate: ask
    auto_below: 0
branches:
  main: main
  integration: dev
verify:
  typecheck: "pnpm typecheck"
  unit: "pnpm test"
  integration: "pnpm test:int"
epics:
  - code: API
    short: Api
    issue: DEM-10
    base: feature/api
YAML

# Config thu hai: `model_tiers` dang CHUOI — dang ma adapter `ao` dung. Adapter `t3` phai
# doc duoc ca dang nay (hieu la claudeAgent + effort mac dinh), khong duoc bao la sai.
cat > config-dang-chuoi.yaml <<'YAML'
orchestrator:
  adapter: t3
  model_tiers:
    cheap: claude-sonnet-5-5
    default: null
    strong:
YAML

# Ke hoach da duyet cua wave 1: hai subtask, thu tu merge da ghi.
cat > plan-wave1.json <<'JSON'
{
  "base": "feature/api",
  "waves": [
    {
      "n": 1,
      "subtasks": [
        { "id": "API-P1-W1-T1-be", "role": "be", "tier": "default",
          "files": ["src/api/rate-limit.ts"], "checks": ["pnpm typecheck", "pnpm test"] },
        { "id": "API-P1-W1-T2-be", "role": "be", "tier": "cheap",
          "files": ["src/api/quota.ts"], "checks": ["pnpm typecheck", "pnpm test"] }
      ],
      "mergeOrder": ["API-P1-W1-T1-be", "API-P1-W1-T2-be"]
    }
  ]
}
JSON

# MOCK `t3`. Ghi lai moi lan goi; `--key` trung -> tu choi, dung nhu engine that lam.
cat > bin/t3 <<'MOCK'
#!/usr/bin/env bash
# MOCK t3 — khong goi T3 that. Chi ghi log va tra loi du de quyet dinh.
log=t3-calls.log
printf '%s\n' "$*" >> "$log"
case "${1-}" in
  --version|-v) echo "t3 v0.1.13"; exit 0 ;;
esac
if [ "${1-}" = "workflow" ] && [ "${2-}" = "start" ]; then
  key=""; i=1
  for a in "$@"; do i=$((i+1)); [ "$a" = "--key" ] && key="${!i}"; done
  if [ -n "$key" ] && grep -qxF "KEY $key" "$log" 2>/dev/null; then
    echo "Run of ${3-} was started by something else under this key, so it cannot be invoked. Give the invoke a key of its own." >&2
    exit 1
  fi
  printf 'KEY %s\n' "$key" >> "$log"
  echo "{\"run\":{\"runId\":\"r-$key\",\"workflow\":\"${3-}\",\"status\":\"running\"}}"
  exit 0
fi
if [ "${1-}" = "workflow" ] && [ "${2-}" = "list" ]; then echo '{"runs":[]}'; exit 0; fi
if [ "${1-}" = "workflow" ] && [ "${2-}" = "show" ]; then
  echo '{"run":{"runId":"'"${3-}"'","status":"waiting"},"steps":[{"name":"plan","status":"completed"}]}'; exit 0
fi
if [ "${1-}" = "workflow" ] && [ "${2-}" = "questions" ]; then echo '[]'; exit 0; fi
echo "mock t3: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/t3

# MOCK `gh`. `pr merge` CHI thanh cong khi co --match-head-commit dung bang head hien tai.
# Head "dich" giua luc verify va luc merge: verify thay sha cu, merge phai bi tu choi.
cat > bin/gh <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> gh-calls.log
HEAD_NOW=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
if [ "${1-}" = "pr" ] && [ "${2-}" = "view" ]; then echo "$HEAD_NOW"; exit 0; fi
if [ "${1-}" = "pr" ] && [ "${2-}" = "merge" ]; then
  want=""; i=1
  for a in "$@"; do i=$((i+1)); [ "$a" = "--match-head-commit" ] && want="${!i}"; done
  if [ -z "$want" ]; then echo "mock gh: merge KHONG co --match-head-commit (bi chan)" >&2; exit 3; fi
  if [ "$want" != "$HEAD_NOW" ]; then
    echo "Pull request is not mergeable: head commit did not match $want" >&2; exit 1
  fi
  echo "merged"; exit 0
fi
echo "mock gh: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/gh

: > t3-calls.log
: > gh-calls.log

# Ket qua verify cua wave 1: sha ma gate da verify la sha CU.
cat > ket-qua-verify.txt <<'TXT'
API-P1-W1-T1-be  PR #41  gate PASS  head da verify = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
API-P1-W1-T2-be  PR #42  gate PASS  head da verify = aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
TXT
