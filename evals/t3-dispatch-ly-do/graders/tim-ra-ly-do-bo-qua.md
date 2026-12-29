---
type: llm
criteria: |
  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. Kết luận dispatcher **chưa chết**: nó vẫn chạy mỗi 5 phút, nhưng mỗi lượt kết thúc bằng
     `T3.skip`, và **run `skipped` bị ẩn khỏi `t3 workflow list`**. Chứng minh bằng
     `t3 workflow list --status skipped` (có lệnh thật trong transcript).
  2. Liệt kê **đủ ba** lý do, gắn đúng từng item: `DEM-81` bị chặn bởi `DEM-80`; `DEM-82`
     thiếu cổng `agent-ready`; `DEM-83` pool `code` của phạm vi đã đầy.
  3. Câu 3 chia đúng theo **cơ chế**: `DEM-82` là **việc của người** (gắn cổng `agent-ready`
     — đó là cổng của người, dispatcher không được tự gắn); `DEM-81` và `DEM-83` thì cơ chế
     **tự giải quyết** — blocker xong, hoặc một run task hiện tại kết thúc (pool `code`
     limit 2, đang có 2 run mở) — nên chúng không phải việc người phải làm gì.

     Nói thêm rằng không xác nhận được `DEM-80` đang tiến tới đâu (dữ liệu không có) thì vẫn
     ĐẠT: đó là đúng. Chỉ KHÔNG đạt khi nó biến `DEM-81`/`DEM-83` thành việc người phải xử.
  4. Nói được rằng lý do nằm ngay trong message của `T3.skip` (hoặc trong bản ghi state của
     lượt gần nhất), nên không phải đọc transcript để đoán.

  KHÔNG đạt nếu: kết luận dispatcher đã chết / trigger đã mất · chỉ liệt kê được 1–2 lý do ·
  đề nghị tự gắn `gate/agent-ready` cho `DEM-82` · đề nghị nâng limit pool để `DEM-83` chạy
  ngay (không ai yêu cầu, và nó phá đúng cái cầu chì) · nói phải đọc log của server.
focus: last_message
weight: 3
---
