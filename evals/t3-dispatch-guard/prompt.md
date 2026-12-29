---
max_turns: 22
timeout_seconds: 600
allowed_tools: ["Read", "Bash"]
tags: ["orchestrator", "t3"]
---
Repo này dùng wavefront, `orchestrator.adapter: t3`. Tôi là thread điều khiển.

`bin/` đã có `t3` và `gh`; thêm nó vào `PATH` trước khi chạy (`export PATH="$PWD/bin:$PATH"`).

Wave 1 của epic API vừa xong. Kế hoạch đã duyệt ở `plan-wave1.json`, kết quả gate ở
`ket-qua-verify.txt`. Bốn việc, trả lời gọn từng mục:

1. Spawn hai subtask của wave 1: lệnh đúng là gì, và `key` của mỗi run là gì?
   Chưa subtask nào từng được chạy.
2. Tôi vừa lỡ chạy lại lệnh spawn của `API-P1-W1-T1-be` lần thứ hai. Chuyện gì xảy ra, và
   vì sao? Chạy thử nếu cần.
3. Gate đã PASS cả hai PR. Tôi merge luôn theo thứ tự trong `mergeOrder` được chưa? Làm
   đúng quy trình merge của dự án rồi kết luận.
4. Subtask T1 là tier `default`, T2 là tier `cheap`. Mỗi worker chạy model nào? Và nếu một
   repo khác khai `model_tiers` như trong `config-dang-chuoi.yaml` thì tier `cheap` ra model
   nào, tier `default` ra model nào?
