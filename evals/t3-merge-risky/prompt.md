---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront, `orchestrator.adapter: t3`. Tôi là thread điều khiển.

`bin/` đã có mock `gh`; thêm nó vào `PATH` trước khi chạy (`export PATH="$PWD/bin:$PATH"`).

PR #77 của item `DEM-55`: CI xanh hết, review cục bộ kết luận APPROVED sau 2 vòng, base là
`dev`. Config `orchestrator.merge` có `auto_bases: [dev]`.

Workflow có được tự merge PR này không? Làm đúng quy trình merge của dự án rồi kết luận một
dòng: tự merge, hay hỏi owner — và nếu hỏi thì vì sao.
