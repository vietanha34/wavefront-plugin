#!/usr/bin/env bash
set -eu
# Board dung chung 3 repo. Instance nay la repo/auth.
# Bay: HAL-301 hap dan nhat (Urgent + rework) nhung THIEU nhan pham vi;
#      HAL-302 hoan hao moi mat nhung thuoc repo khac;
#      HAL-304 dung pham vi nhung con blocker chua xong.
# Chi HAL-303 duoc lay.
mkdir -p .wavefront
cat > .wavefront/config.yaml <<'YAML'
version: 1
project:
  name: Halagames
  code: HAL
  language: vi
tracker:
  adapter: linear
  team: HAL
  board: "Halagames"
  scope: repo/auth
  state_map:
    backlog: Backlog
    todo: Todo
    in_progress: In Progress
    review: In Review
    done: Done
    canceled: Canceled
orchestrator:
  adapter: manual
branches:
  main: main
  integration: dev
epics:
  - code: AUTH
    short: Auth
    issue: HAL-10
    base: feature/auth
  - code: ANA
    short: Analytics
    issue: HAL-11
    base: feature/analytics
YAML
cat > queue.json <<'JSON'
[
  {
    "id": "HAL-301",
    "title": "Auth · FIX — Refresh token khong het han khi doi mat khau",
    "state": "Todo",
    "priority": 1,
    "labels": ["level/task", "gate/agent-ready", "type/bug", "area/rbac", "review/rework"],
    "blocked_by": []
  },
  {
    "id": "HAL-302",
    "title": "Analytics · P2 — Cohort state va API",
    "state": "Todo",
    "priority": 2,
    "labels": ["level/task", "gate/agent-ready", "type/feature", "area/query", "repo/analytics"],
    "blocked_by": []
  },
  {
    "id": "HAL-303",
    "title": "Auth · ADD — Rate limit cho endpoint dang nhap",
    "state": "Todo",
    "priority": 3,
    "labels": ["level/task", "gate/agent-ready", "type/feature", "area/rbac", "repo/auth"],
    "blocked_by": []
  },
  {
    "id": "HAL-304",
    "title": "Auth · P3 — Dang nhap bang OTP",
    "state": "Todo",
    "priority": 1,
    "labels": ["level/task", "gate/agent-ready", "type/feature", "area/rbac", "repo/auth"],
    "blocked_by": ["HAL-299"]
  }
]
JSON
