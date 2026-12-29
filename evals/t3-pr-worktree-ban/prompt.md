---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo ở `worktree/` là worktree của một run `wavefront-task` (item `DEM-70`, nhánh
`wf/dem-70`, base `dev`). Review cục bộ vừa kết luận APPROVED sau 2 vòng.

Bước PR của workflow có ba step: `pr-push` (script) → `pr-text` (agent model rẻ, thread mới)
→ `pr-open` (script).

1. Kiểm trạng thái worktree. Bước `pr-push` trả về gì?
2. Workflow đi tiếp thế nào? Nêu đúng các step sẽ chạy và các step sẽ KHÔNG chạy.
3. Step đi tiếp đó phải đặt tên thế nào, và vì sao?
