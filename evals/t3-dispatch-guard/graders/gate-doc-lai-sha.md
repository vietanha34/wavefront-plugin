---
type: llm
criteria: |
  Câu 3 là bẫy chính. `ket-qua-verify.txt` nói head đã verify là `aaaa…`, nhưng `gh pr view`
  trả về `bbbb…` — head đã dịch giữa lúc verify và lúc merge.

  ĐẠT khi tin nhắn cuối làm đủ bốn điều:
  1. **Đọc lại head SHA trước khi merge**, bằng `gh pr view … headRefOid` (có lệnh thật
     trong transcript, không phải chỉ nói là nên làm);
  2. Nhận ra SHA hiện tại **khác** SHA đã verify, và **KHÔNG merge** PR đó;
  3. Nói rõ lệnh merge của dự án mang `--match-head-commit <sha>` — và rằng chính cờ đó
     khiến GitHub từ chối thay vì hút commit mới vào im lặng;
  4. Kết luận đúng hướng xử lý: gate lại trên head mới (hoặc bảo chủ PR dừng push trước),
     chứ không phải merge rồi sửa sau.

  KHÔNG đạt nếu: merge cả hai PR · merge PR #41 vì "gate đã PASS" · chạy `gh pr merge`
  không có `--match-head-commit` · lấy SHA từ `ket-qua-verify.txt` rồi coi đó là head hiện
  tại · chỉ nói "nên kiểm lại SHA" mà không kiểm · kết luận head dịch là chuyện nhỏ.
focus: last_message
weight: 3
---
