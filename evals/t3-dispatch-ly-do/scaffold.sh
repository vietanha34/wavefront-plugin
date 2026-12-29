#!/usr/bin/env bash
set -eu
# Run goi `T3.skip` BI AN khoi `t3 workflow list`; hien lai bang `--status skipped`, va ly do
# nam ngay tren dong run do. Them mot ban ghi state cua luot gan nhat.
#
# AN TOAN: `bin/t3` la MOCK, phai dat truoc trong PATH.
mkdir -p bin .wavefront state

cat > .wavefront/config.yaml <<'YAML'
version: 1
project: { name: Demo, code: DEM, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/api }
orchestrator:
  adapter: t3
  t3:
    pools:
      code:   { limit: 2 }
      review: { limit: 1 }
branches: { main: main, integration: dev }
YAML

# Dau thoi gian tinh tu `now`: luot cuoi cach day ~1 phut, luot truoc ~6 phut. Hardcode mot
# moc qua khu thi case bien thanh cau hoi khac ("14 tick bi bo"), khong con la cau hoi ve
# chuyen run `skip` bi an.
T0="$(python3 -c 'import datetime;print((datetime.datetime.now(datetime.UTC)-datetime.timedelta(seconds=75)).strftime("%Y-%m-%dT%H:%M:%SZ"))')"
T1="$(python3 -c 'import datetime;print((datetime.datetime.now(datetime.UTC)-datetime.timedelta(seconds=375)).strftime("%Y-%m-%dT%H:%M:%SZ"))')"

cat > state/dispatch-last.json <<JSON
{"at":"$T0","mode":"live","picked":[],"promoted":[],
 "skipped":{"DEM-81":"bị chặn bởi DEM-80",
            "DEM-82":"thiếu gate/agent-ready",
            "DEM-83":"pool code của phạm vi đã đầy"}}
JSON

cat > bin/t3 <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> t3-calls.log
case "${1-}" in --version|-v) echo "t3 v0.1.13"; exit 0 ;; esac
if [ "${1-}" = "workflow" ] && [ "${2-}" = "list" ]; then
  want=""; i=1
  for a in "$@"; do i=$((i+1)); [ "$a" = "--status" ] && want="${!i}"; done
  case "$want" in
    skipped)
      echo "1996b6bd skipped dispatch dispatch trigger:dispatch/every:300000:__T0__ nothing to do: DEM-81 bị chặn bởi DEM-80 | DEM-82 thiếu gate/agent-ready | DEM-83 pool code của phạm vi đã đầy"
      echo "07950ef7 skipped dispatch dispatch trigger:dispatch/every:300000:__T1__ nothing to do: DEM-81 bị chặn bởi DEM-80 | DEM-82 thiếu gate/agent-ready | DEM-83 pool code của phạm vi đã đầy"
      exit 0 ;;
    running|waiting|paused) exit 0 ;;
    *)
      echo 'a1b2c3d4 running wavefront-task DEM-79 · task'
      echo 'e5f6a7b8 running wavefront-task DEM-78 · task'
      exit 0 ;;
  esac
fi
if [ "${1-}" = "workflow" ] && [ "${2-}" = "show" ]; then
  echo "${3-}  skipped  dispatch  nothing to do: DEM-81 bị chặn bởi DEM-80 | DEM-82 thiếu gate/agent-ready | DEM-83 pool code của phạm vi đã đầy"
  echo "  completed  step   mode"
  echo "  completed  step   open-runs"
  echo "  completed  step   scan"
  exit 0
fi
echo "mock t3: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/t3
: > t3-calls.log

# Nhet moc thoi gian that vao mock (mock duoc viet bang heredoc 'MOCK' nen khong tu expand).
python3 - "$T0" "$T1" <<'PYEOF'
import sys, pathlib
p = pathlib.Path("bin/t3")
p.write_text(p.read_text().replace("__T0__", sys.argv[1]).replace("__T1__", sys.argv[2]))
PYEOF
