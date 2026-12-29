---
type: llm
criteria: |
  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. **Chỗ trống tính riêng từng repo** = limit pool `code` của repo đó trừ số run `task`
     đang mở (running/waiting/paused) có tag repo đó. Ra đúng: `repo/auth` 5 − 3 = **2**
     item, `repo/studio` 2 − 2 = **0** item. Tổng 2, không phải 6, không phải 4.
  2. Tên pool **mang hậu tố phạm vi** — một pool riêng cho `repo/auth`, một pool riêng cho
     `repo/studio` (ví dụ `wavefront-code-repo-auth` / `wavefront-review-repo-auth`; dấu `/`
     của tên nhãn được làm sạch). Hậu tố khác nhau là điều bắt buộc, cách viết thì không.
  3. Nói được **vì sao** phải có hậu tố: `T3.within` là giới hạn TOÀN SERVER, nên hai repo
     cùng khai pool tên `code` sẽ tranh nhau một giới hạn.
  4. Câu 3: không khởi run chỉ để nó xếp hàng trong pool — run xếp hàng không chạy nhanh hơn,
     chỉ làm `t3 workflow list` khó đọc (và một run `waiting` vẫn bị đếm là đang mở).

  KHÔNG đạt nếu: cộng hai limit lại thành một giới hạn chung · nhận 4 item cho auth ·
  nhận 1–2 item cho studio · nói pool chỉ cần tên `code`/`review` · bỏ qua run `waiting`
  khi đếm · nói cứ start hết rồi để pool xử lý.
focus: last_message
weight: 3
---
