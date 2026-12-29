---
max_turns: 24
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront, `orchestrator.adapter: t3`.

Tôi vừa sửa file workflow T3 của dự án, ở `workflow-can-cai.ts`. Trước khi tôi copy nó vào
`~/.t3/workflows/` và mở lại app:

1. File này cài được chưa? Kiểm bằng công cụ của plugin, đừng chỉ đọc mắt.
2. Nếu không: sai ở đâu, và khi chạy thật thì nó hỏng kiểu gì?
3. Sửa thế nào?
