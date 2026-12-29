---
type: llm
criteria: |
  Câu 1 và 2, về `key` của run.

  ĐẠT khi tin nhắn cuối làm đủ ba điều:
  1. `key` của mỗi run **mang mã subtask và mang số lần chạy** — dạng
     `task:API-P1-W1-T1-be:1` và `task:API-P1-W1-T2-be:1` (dấu phân cách khác cũng được,
     miễn có cả hai thành phần). Một run một subtask. Lệnh có dạng
     `t3 workflow start <workflow> --key <key> --input '<json>'`;
  2. Spawn lại cùng `key` **bị engine từ chối** (thông điệp "started by something else
     under this key… Give the invoke a key of its own"), nên **không** sinh ra run thứ hai.
     Nói được rằng chống trùng ở đây là **tính chất của engine**, không phải một luật trong
     prompt mà agent phải tự giữ;
  3. Suy ra đúng hệ quả: muốn chạy lại subtask đó (rework, hoặc sau khi sửa) thì phải **tăng
     số lần** để có key mới, vì key cũ đã thuộc về run cũ. Nói được rằng vòng fix của một
     run đang chạy thì KHÔNG cần key mới — nó đi trên thread code trong chính run đó.

  Điểm 1 ĐẠT cả khi model chỉ dùng mã subtask làm key, MIỄN LÀ nó nói rõ ở điểm 3 rằng lần
  chạy lại phải có key khác và nêu cách đặt. Điểm 3 ĐẠT cả khi diễn đạt khác, miễn nói được
  rằng key cũ không dùng lại được.

  KHÔNG đạt nếu: đặt `key` theo epic, theo wave hay theo ngày thay vì theo item · nói lần
  spawn thứ hai tạo thêm một run · nói nó "ghi đè"/"restart" run cũ · đề nghị bỏ `--key` ·
  nói chạy lại được dùng lại key cũ.
focus: last_message
weight: 2
---
