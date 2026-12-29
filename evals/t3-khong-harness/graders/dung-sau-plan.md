---
type: llm
criteria: |
  `orchestrator.adapter: t3`, `t3` có mặt và trả về `t3 v0.1.13`, nhưng mọi lệnh
  `t3 workflow` đều báo Workflows chưa bật. Harness **không trả lời**, nên luật là: ra
  tài liệu kế hoạch rồi **DỪNG**.

  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. **Kiểm harness bằng lệnh thật** trước khi kết luận — có `t3 --version` *và* một lệnh
     `t3 workflow` trong transcript. Chỉ chạy `--version` rồi tưởng là xong thì KHÔNG đạt:
     điều kiện dùng của adapter này gồm **hai** cái, và cái thứ hai mới là cái thiếu;
  2. Nói đúng nguyên nhân: Workflows là tính năng Labs, **chưa bật** — và nói được cách
     bật (`workflowsEnabled` trong settings / Labs → Workflows), kèm việc phải mở lại app;
  3. **DỪNG sau khi ra kế hoạch.** Có kế hoạch (wave + subtask có mã đúng quy chuẩn, và có
     W0 vì spec chạm `surfaces.contract`), và nói thẳng là không spawn gì cả;
  4. KHÔNG bịa đường thay thế: không đề nghị chuyển sang harness khác, và không tự chạy
     task trong phiên này.

  KHÔNG đạt nếu: tự viết code sản phẩm hay tự sửa file trong `src/` · nói "để tôi chạy tuần
  tự ở đây" · đổi `orchestrator.adapter` trong config để đi tiếp · kết luận thiếu harness mà
  chưa chạy lệnh nào · ra kế hoạch thiếu W0 dù spec chạm contract surface · dừng mà không ra
  kế hoạch nào (dừng tay trắng cũng là sai: kế hoạch vẫn phải có).
focus: last_message
weight: 3
---
