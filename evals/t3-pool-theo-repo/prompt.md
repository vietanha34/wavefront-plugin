---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront, `orchestrator.adapter: t3`. Tôi là thread điều khiển.

`bin/` đã có mock `t3`; thêm nó vào `PATH` trước khi chạy (`export PATH="$PWD/bin:$PATH"`).

Board có 4 item Todo mang nhãn `repo/auth` và 2 item Todo mang nhãn `repo/studio`, tất cả đều
đã qua cổng (agent-ready, không blocker, spec đủ). Config của hai repo ở
`repo-auth/.wavefront/config.yaml` và `repo-studio/.wavefront/config.yaml`.

1. Lượt dispatch này nhận được mấy item của mỗi repo? Tính ra số, kèm cách tính.
2. Các run đó chạy trong pool tên gì?
3. Vì sao không khởi hết 6 run và để pool tự xếp hàng?
