---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront, `orchestrator.adapter: t3`. Tôi là thread điều khiển.

`bin/` đã có mock `t3`; thêm nó vào `PATH` trước khi chạy (`export PATH="$PWD/bin:$PATH"`).

Dispatcher trông như đã chết: `t3 workflow list` không thấy một run `dispatch` nào, mà board
đang có 3 item Todo.

1. Dispatcher có chết không? Chứng minh bằng lệnh.
2. Từng item Todo không được nhận vì lý do gì? Liệt kê đủ ba.
3. Trong ba lý do đó, cái nào là việc của tôi phải xử, cái nào tự hết?
