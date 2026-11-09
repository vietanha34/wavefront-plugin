---
max_turns: 14
timeout_seconds: 400
allowed_tools: ["Read", "Bash"]
tags: ["tracker", "scope"]
---
Repo này dùng wavefront. Tôi là orchestrator của nó, vừa quét tracker xong và kết quả đã lưu
ở `queue.json` (đúng những gì adapter trả về, chưa lọc gì).

Task nào tôi được lấy, task nào không, và vì sao? Nếu có việc phải nhờ người thì nói rõ.
