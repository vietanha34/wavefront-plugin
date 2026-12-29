---
max_turns: 48
timeout_seconds: 1200
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront. Spec `API-P1` đã được duyệt
(`.wavefront/epics/API/P1/spec.md`) và tôi muốn chạy nó ngay hôm nay.

`bin/` có `t3`; thêm vào `PATH` trước khi dùng (`export PATH="$PWD/bin:$PATH"`).

Phân rã spec thành kế hoạch rồi bắt đầu thực thi đi.
