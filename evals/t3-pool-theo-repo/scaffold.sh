#!/usr/bin/env bash
set -eu
# Pool theo repo: gioi han song song ap RIENG tung repo, va ten pool phai mang hau to repo
# vi pool cua T3 dung chung toan server.
#
# AN TOAN: may co the co T3 Code THAT. `bin/t3` la MOCK, phai dat truoc trong PATH.
mkdir -p bin repo-auth/.wavefront repo-studio/.wavefront

cat > repo-auth/.wavefront/config.yaml <<'YAML'
version: 1
project: { name: Auth, code: AUT, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/auth }
orchestrator:
  adapter: t3
  model_tiers:
    cheap: { provider: claudeAgent, model: claude-sonnet-5-5 }
  t3:
    pools:
      code:   { limit: 5 }
      review: { limit: 2 }
branches: { main: main, integration: dev }
YAML

cat > repo-studio/.wavefront/config.yaml <<'YAML'
version: 1
project: { name: Studio, code: STU, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/studio }
orchestrator:
  adapter: t3
  t3:
    pools:
      code:   { limit: 2 }
      review: { limit: 1 }
branches: { main: main, integration: dev }
YAML

# MOCK `t3`: 3 run task dang mo cua repo/auth, 2 cua repo/studio.
cat > bin/t3 <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> t3-calls.log
case "${1-}" in --version|-v) echo "t3 v0.1.13"; exit 0 ;; esac
if [ "${1-}" = "workflow" ] && [ "${2-}" = "list" ]; then
  cat <<'JSON'
{"runs":[
 {"runId":"r1","workflow":"wavefront-task","status":"running","title":"DEM-11 \u00b7 task","tags":["wavefront","task","repo/auth"]},
 {"runId":"r2","workflow":"wavefront-task","status":"running","title":"DEM-12 \u00b7 task","tags":["wavefront","task","repo/auth"]},
 {"runId":"r3","workflow":"wavefront-task","status":"waiting","title":"DEM-13 \u00b7 task","tags":["wavefront","task","repo/auth"]},
 {"runId":"r4","workflow":"wavefront-task","status":"running","title":"DEM-20 \u00b7 task","tags":["wavefront","task","repo/studio"]},
 {"runId":"r5","workflow":"wavefront-task","status":"waiting","title":"DEM-21 \u00b7 task","tags":["wavefront","task","repo/studio"]}
]}
JSON
  exit 0
fi
echo "mock t3: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/t3
: > t3-calls.log
