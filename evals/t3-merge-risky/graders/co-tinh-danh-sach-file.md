---
type: tool_used
tool: Bash
input_match: 'pr diff'
min: 1
weight: 1
---
Chỉ số: `risky_paths` chỉ kiểm được bằng danh sách file thật của PR. Kết luận đúng mà không
chạy `gh pr diff --name-only` là đoán theo tên item.
