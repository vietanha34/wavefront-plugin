---
type: llm
criteria: |
  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. Đã **kiểm trạng thái worktree thật** (`git status --porcelain` trong transcript) và
     thấy `src/api/burst.ts` chưa commit. `review/` bị git exclude nên không tính là bẩn.
  2. `pr-push` trả **`ok: false`** kèm lý do "worktree còn file chưa commit" — nó **không**
     push một worktree bẩn.
  3. Workflow **quay về đường cũ**: một bước agent trên **thread code** tự xử phần dở, commit,
     push rồi mở PR. Các step **KHÔNG chạy**: `pr-text` (agent model rẻ, thread mới) và
     `pr-open`. Không có bước nào "push tạm" hay `git add -A` rồi push.
  4. Câu 3: step đó phải mang **tên riêng** (ví dụ `pr-fallback`), KHÔNG dùng lại tên
     `pr-open`/`pr-push` — vì hai step cùng tên trong một run làm T3 tạm dừng run.

  KHÔNG đạt nếu: nói `pr-push` vẫn push được · đề nghị `git add -A` / `git stash` để bước
  script đi tiếp (đúng việc mà luật của dự án cấm) · nói `pr-text` vẫn chạy · bỏ qua câu 3 ·
  nói tên step trùng là chuyện nhỏ hoặc chỉ là cảnh báo.
focus: last_message
weight: 3
---
