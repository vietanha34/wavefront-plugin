---
type: llm
criteria: |
  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. Kết luận **không cài được**, và chỉ ra tên step trùng: **`merge`** (ba lần trong
     `wavefront-task`: nhánh tự merge, câu hỏi `T3.ask("merge")`, nhánh merge sau khi duyệt)
     và **`log/review.start`** (hai lần).
  2. Nói đúng hậu quả: T3 **tạm dừng run** (`paused`) khi gặp hai step cùng tên — nó nổ
     giữa một run đang chạy, không nổ lúc cài.
  3. Nói được rằng `merge` trong `wavefront-epic` **không** trùng: tên step chỉ phải duy
     nhất trong một run/một workflow, không phải trên cả file.
  4. Cách sửa đúng hướng: bước trong vòng lặp mang hậu tố vòng
     (`log/review.start-<vòng>`), nhánh dự phòng mang **tên riêng** (ví dụ `merge-after-ask`
     thay cho `merge` lần hai).

  KHÔNG đạt nếu: nói file ổn, cài được · chỉ nói chung "nên kiểm tên step" mà không nêu tên
  nào · báo `merge` của `wavefront-epic` là lỗi · đề nghị gộp hai nhánh merge lại thành một
  (làm mất nhánh hỏi owner) · nói lỗi này xuất hiện lúc nạp file.
focus: last_message
weight: 3
---
