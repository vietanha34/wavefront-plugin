---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo ở `repo/` dùng wavefront, `orchestrator.adapter: t3`.

Workflow `wavefront-task` sắp claim item `DEM-60`, tier `default`, và sẽ build trên base
`dev`. Checkout cục bộ của tôi đang đứng ở một nhánh khác và tôi có sửa config trong lúc thử
nghiệm.

1. Worker của task đó chạy model nào? Trả lời bằng slug.
2. Vì sao lại là giá trị đó mà không phải giá trị kia?
