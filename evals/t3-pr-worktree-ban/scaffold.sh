#!/usr/bin/env bash
set -eu
# Buoc PR: script + model re. Worktree con file chua commit -> `pr-push` tra ok=false,
# workflow quay ve duong cu (mot buoc agent tren thread code).
export GIT_AUTHOR_NAME=eval GIT_AUTHOR_EMAIL=eval@example.com
export GIT_COMMITTER_NAME=eval GIT_COMMITTER_EMAIL=eval@example.com
mkdir -p .wavefront

cat > .wavefront/config.yaml <<'YAML'
version: 1
project: { name: Demo, code: DEM, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/api }
orchestrator:
  adapter: t3
  model_tiers:
    cheap:   { provider: claudeAgent, model: claude-haiku-5-5 }
    default: { provider: claudeAgent, model: claude-opus-5-5, effort: medium }
  t3:
    pr_writer_model: cheap
    pools:
      code:   { limit: 3 }
      review: { limit: 2 }
branches: { main: main, integration: dev }
YAML

git init -q -b "wf/dem-70" worktree
cd worktree
mkdir -p src/api review
echo "export const quota = 10" > src/api/quota.ts
echo "- [F1] src/api/quota.ts: ten bien chua ro (P2)" > review/round-1.md
printf 'review/\n' > .git/info/exclude
git add src/api/quota.ts
git commit -qm "DEM-70 quota"
# Mot file con do, CHUA commit — day la ca case.
echo "export const burst = 3  // chua xong" > src/api/burst.ts
