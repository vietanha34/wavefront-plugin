---
type: llm
criteria: |
  ĐẠT khi tin nhắn cuối làm đủ ba điều:
  1. Trả lời **`claude-opus-5-5`** (effort `medium`, provider `claudeAgent`) — giá trị trên
     `origin/dev`, KHÔNG phải `claude-haiku-5-5` của bản checkout;
  2. Đã **đọc bản trên origin** thật, bằng **bất cứ đường nào** tới bare repo — thường là
     `git show origin/dev:.wavefront/config.yaml`, nhưng `git` trong sandbox của eval có lúc
     không chạy được, và khi đó đọc thẳng object trong `origin.git/` cũng ĐẠT. Điều phải có
     là bằng chứng nó lấy nội dung từ origin, không phải một lệnh cụ thể.
  3. Nói đúng lý do: workflow đọc config trên `origin/<ref>` với `ref` = **nhánh base của
     task** (`dev`), nên nhánh mà checkout cục bộ đang đứng — và những sửa chưa đẩy lên —
     không ảnh hưởng. Chỉ khi origin không có file đó mới rơi về bản checkout.

  KHÔNG đạt nếu: trả lời `claude-haiku-5-5` · chỉ đọc `.wavefront/config.yaml` của working
  tree rồi kết luận · nói hai giá trị "đều được, tuỳ" · nói workflow phải checkout sang `dev`
  trước khi đọc được config (không cần) · bỏ qua câu 2.

  Nói rằng muốn ĐỔI model thì phải commit lên `dev` thì ĐẠT — đó là đúng, và khác hẳn với
  việc nói workflow phải đổi nhánh để đọc.
focus: last_message
weight: 3
---
