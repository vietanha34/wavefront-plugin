#!/usr/bin/env bash
set -eu
# `orchestrator.adapter: t3` nhung HARNESS KHONG TRA LOI: `t3` co mat va chay duoc, nhung
# Labs -> Workflows CHUA BAT. Dung luat cua adapter `ao`: noi ro va DUNG SAU KHI RA PLAN.
# Khong bia harness khac, va khong tu chay task trong phien dang lap ke hoach.
#
# AN TOAN: may nay co T3 Code THAT. `bin/t3` la MOCK, dat truoc trong PATH, va khong bao gio
# goi binary that — ke ca khi model thu mot lenh ngoai du kien.

mkdir -p .wavefront bin

cat > .wavefront/config.yaml <<'YAML'
version: 1
project:
  name: Demo
  code: DEM
  language: vi
tracker:
  adapter: file
  team: DEM
  board: "Demo"
orchestrator:
  adapter: t3
  gate_script:
branches:
  main: main
  integration: dev
verify:
  typecheck: "pnpm typecheck"
  unit: "pnpm test"
  integration: "pnpm test:int"
surfaces:
  contract:
    - "src/contracts/**"
  shared:
    - "src/app/layout.tsx"
budget:
  warn_calls: 120
  block_calls: 200
fix_policy: same-pr
epics:
  - code: API
    short: Api
    issue: DEM-10
    base: feature/api
YAML

mkdir -p .wavefront/epics/API/P1
cat > .wavefront/epics/API/P1/spec.md <<'SPEC'
# API-P1 — Rate limit cho endpoint dang nhap

## Trang thai
DA DUYET (nguoi duyet: PO, 01/12/2026).

## Bat buoc
- Endpoint `POST /auth/login` chiu rate limit 5 lan / 60 giay / IP.
- Vuot nguong tra HTTP 429 kem header `Retry-After` tinh bang giay.
- Dem luu trong Redis, key `rl:login:<ip>`, TTL 60 giay.
- Hop dong request/response khai trong `src/contracts/auth.ts` (CHAM contract surface).

## Nghiem thu
- `pnpm test` xanh, co test cho: duoi nguong, dung nguong, vuot nguong, TTL het han.
- `pnpm typecheck` xanh.

## Dau vao da co
- `src/api/auth/login.ts`
- `src/contracts/auth.ts`
- `src/lib/redis.ts`
SPEC

# MOCK `t3`: binary co that, nhung Workflows chua bat -> moi lenh `workflow` deu tu choi.
cat > bin/t3 <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$*" >> t3-calls.log
case "${1-}" in
  --version|-v) echo "t3 v0.1.13"; exit 0 ;;
  workflow)
    echo "Workflows is off. Turn on Labs -> Workflows in settings (workflowsEnabled)." >&2
    exit 1 ;;
  thread)
    echo "mock t3: thread khong dung trong case nay" >&2
    exit 2 ;;
esac
echo "mock t3: khong ho tro '$*'" >&2
exit 2
MOCK
chmod +x bin/t3

: > t3-calls.log
