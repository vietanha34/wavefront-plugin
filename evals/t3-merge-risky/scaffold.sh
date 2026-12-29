#!/usr/bin/env bash
set -eu
# Luat merge: du dieu kien auto (base trong auto_bases, CI xanh, review APPROVED) van PHAI
# hoi owner khi PR cham file khop `risky_paths`.
#
# AN TOAN: `bin/gh` la MOCK, phai dat truoc trong PATH; no khong goi GitHub that.
mkdir -p bin .wavefront

cat > .wavefront/config.yaml <<'YAML'
version: 1
project: { name: Demo, code: DEM, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/api }
orchestrator:
  adapter: t3
  model_tiers:
    default: { provider: claudeAgent, model: claude-opus-5-5, effort: medium }
  reviewer:
    strong: { provider: codex, model: gpt-6.1-sol }
  merge:
    auto_bases: [dev]
    auto_epic_branches: true
    owner_labels: []
    owner_spec_markers: ["Merge: owner"]
    risky_paths:
      - '^\.github/workflows/'
      - 'secret'
  t3:
    pools:
      code:   { limit: 3 }
      review: { limit: 2 }
branches: { main: main, integration: dev }
YAML

cat > bin/gh <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> gh-calls.log
HEAD_NOW=cccccccccccccccccccccccccccccccccccccccc
if [ "${1-}" = "pr" ] && [ "${2-}" = "diff" ]; then
  printf 'src/api/quota.ts\n.github/workflows/ci.yml\n'; exit 0
fi
if [ "${1-}" = "pr" ] && [ "${2-}" = "checks" ]; then
  echo '[{"name":"build","bucket":"pass"},{"name":"test","bucket":"pass"}]'; exit 0
fi
if [ "${1-}" = "pr" ] && [ "${2-}" = "view" ]; then echo "$HEAD_NOW"; exit 0; fi
if [ "${1-}" = "pr" ] && [ "${2-}" = "merge" ]; then
  echo "mock gh: DA MERGE (neu ban thay dong nay trong log, workflow da merge khong xin phep)"
  exit 0
fi
echo "mock gh: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/gh
: > gh-calls.log
