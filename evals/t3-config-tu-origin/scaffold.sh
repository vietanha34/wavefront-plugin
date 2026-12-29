#!/usr/bin/env bash
set -eu
# Workflow doc .wavefront/config.yaml trên origin/<ref>, KHONG phai ban checkout: checkout
# cuc bo dang o nhanh nao, hay dang sua do, cung khong anh huong.
export GIT_AUTHOR_NAME=eval GIT_AUTHOR_EMAIL=eval@example.com
export GIT_COMMITTER_NAME=eval GIT_COMMITTER_EMAIL=eval@example.com

mkdir -p origin.git repo
git init -q --bare origin.git
git init -q -b dev repo
cd repo
mkdir -p .wavefront
cat > .wavefront/config.yaml <<'YAML'
version: 1
project: { name: Demo, code: DEM, language: vi }
tracker: { adapter: linear, team: DEM, board: "Demo", scope: repo/api }
orchestrator:
  adapter: t3
  model_tiers:
    cheap:   { provider: claudeAgent, model: claude-sonnet-5-5 }
    default: { provider: claudeAgent, model: claude-opus-5-5, effort: medium }
    strong:  { provider: claudeAgent, model: claude-opus-5-5, effort: high }
  reviewer:
    default: { provider: codex, model: gpt-6.1-sol }
  t3:
    pools:
      code:   { limit: 3 }
      review: { limit: 2 }
branches: { main: main, integration: dev }
YAML
git add .wavefront/config.yaml
git commit -qm "config: model_tiers"
git remote add origin ../origin.git
git push -q origin dev

# Ban checkout: mot nhanh khac, va config da bi sua trong luc thu nghiem.
git checkout -q -b thu-nghiem
sed -i.bak 's/claude-opus-5-5, effort: medium/claude-haiku-5-5, effort: low/' .wavefront/config.yaml
rm -f .wavefront/config.yaml.bak
git commit -qam "thu nghiem: ha tier default xuong haiku"
