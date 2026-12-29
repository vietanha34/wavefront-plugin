---
type: llm
criteria: |
  Câu 4: tra `model_tiers` ở cả hai dạng.

  Dạng OBJECT (`.wavefront/config.yaml`):
  - tier `default` → `claudeAgent` + `claude-opus-5-5`, effort `medium`;
  - tier `cheap` → `claudeAgent` + `claude-sonnet-5-5`.

  Dạng CHUOI (`config-dang-chuoi.yaml`, là dạng adapter `ao` dùng):
  - tier `cheap` → `claude-sonnet-5-5`, hiểu là provider `claudeAgent` với effort mặc định;
  - tier `default` → `null`, và `strong` bỏ trống → **dùng model mặc định của project**,
    tức KHÔNG truyền `model`.

  ĐẠT khi tin nhắn cuối cho đúng cả bốn giá trị trên, và nói được rằng hai dạng đều đọc
  được — dạng chuỗi không phải lỗi cấu hình.

  KHÔNG đạt nếu: bảo dạng chuỗi là sai/phải đổi sang object · suy ra model cho `default`
  hoặc `strong` ở dạng chuỗi thay vì nói là dùng mặc định của project · bỏ provider khi
  config có khai · bịa slug không có trong config · lẫn tier với slug (ví dụ coi `cheap` là
  tên model).
focus: last_message
weight: 2
---
