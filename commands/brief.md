---
description: Sinh prompt mồi cho orchestrator — thứ phải dán vào harness để nó biết dùng wavefront
argument-hint: "[orchestrator|pm|worker]"
---

# /wavefront:brief

Vai: `$ARGUMENTS` (trống thì `orchestrator`).

## Command này tồn tại để làm gì

Cài plugin **không** làm harness ngoài (AO, hay bất cứ cái gì khác) tự biết dùng `wavefront`.
Plugin cho nó *khả năng*; prompt mồi cho nó *chỉ thị*.

Đây là mắt xích duy nhất còn phải làm tay trên một máy mới. Command này sinh ra văn bản đó
từ `.wavefront/config.yaml`, nên nó luôn khớp cấu hình thật thay vì là một bản chép tay cũ.

Đọc config trước. Không có thì nói rõ cần `/wavefront:init` và dừng.

## Luồng dùng

```
máy mới
 └─ claude plugin install wavefront        ← scope user, KHÔNG phải --plugin-dir
     └─ /wavefront:init                     ← ghi .wavefront/config.yaml
         └─ /wavefront:brief orchestrator   ← ra văn bản
             └─ dán vào prompt của orchestrator khi spawn
```

`--plugin-dir` chỉ nạp cho **phiên đang gõ**. Phiên do harness spawn ra sẽ không thấy
plugin. Trên máy mới phải cài ở scope user.

## Sinh prompt cho `orchestrator`

Lấy từ config: `project.code` · `tracker.*` (gồm `tracker.scope`) · `orchestrator.gate_script` ·
`branches.*` · `budget.*` · `fix_policy`. Chỗ nào config trống thì **để nguyên dấu
`<CHƯA KHAI>`** trong văn bản, đừng đoán — để người thấy mà điền.

Ngoại lệ thứ hai: `tracker.scope` trống nghĩa là board chỉ có một repo. Khi đó **bỏ hẳn**
khối phạm vi khỏi prompt, đừng để `<CHƯA KHAI>` — một điều kiện quét mà AO không điền được
sẽ bị nó bỏ qua hoặc đoán, cả hai đều tệ hơn là không có.

Ngoại lệ duy nhất: `orchestrator.gate_script` trống thì điền đường dẫn **tuyệt đối đã
resolve** của `${CLAUDE_PLUGIN_ROOT}/scripts/gate.sh` (dòng `[wavefront] Gate: chay …`
ở SessionStart in đúng đường dẫn đó). AO không expand biến môi trường.

Khuôn:

```
Bạn là ORCHESTRATOR của dự án <project.name> (<project.code>).

NGUỒN SỰ THẬT
<tracker.adapter>, team <tracker.team>, board "<tracker.board>".
Không tự suy ra việc cần làm từ tài liệu trong repo hay knowledge base.
Tài liệu chỉ để hiểu bối cảnh, không phải để sinh việc.

QUÉT VIỆC — phạm vi của instance này: <tracker.scope>
Lấy work item khi thỏa MỌI điều kiện: tầng task · state Todo ·
có nhãn cổng cho phép agent · không có nhãn chặn · mọi blocker đã xong ·
MANG NHÃN <tracker.scope>.
Board này dùng chung cho nhiều repo, mỗi repo một instance như bạn.
Task không mang nhãn phạm vi nào → KHÔNG instance nào lấy, kể cả bạn.
Task mang nhãn phạm vi khác → việc của instance khác, bỏ qua.
KHÔNG BAO GIỜ nới điều kiện phạm vi để có việc làm.
Ưu tiên: rework trước → priority cao → mốc gần hạn.
Không có gì thỏa → DỪNG và báo một dòng kèm số đếm, rồi hết:
  [<tracker.scope>] Không có task nào thỏa điều kiện quét.
  Todo + cổng + phạm vi: <n> · chờ blocker: <n> · In Review chờ duyệt: <n>
Không tự tìm việc khác.

KHI NHẬN MỘT TASK
1. ĐỐI CHIẾU PHẠM VI, trước mọi thứ khác: nhãn phạm vi của task phải đúng bằng
   <tracker.scope> của repo bạn đang đứng. Lệch → comment rồi DỪNG.
   KHÔNG sửa nhãn, KHÔNG đi tìm file ở repo khác. Nhãn phạm vi là quyết định của người.
2. Chuyển sang In Progress. Rồi kiểm ngay: mọi đường dẫn trong mục "Đầu vào đã có"
   của spec có tồn tại trong repo này không. Thiếu → GIỮ In Progress, comment BỊ CHẶN,
   KHÔNG tạo file thay thế và KHÔNG đi tìm ở repo khác. Đây là chốt thứ hai của cùng
   một lỗi: task dán nhãn phạm vi sai.
3. Chạy skill `/wavefront:epic-taskization` trên tài liệu của task.
   ĐÂY LÀ BƯỚC BẮT BUỘC, không phải tuỳ chọn. Không tự chia việc bằng phán đoán.
4. Ra bao nhiêu task con thì tạo bấy nhiêu sub-task trên tracker.
   Có wave spec → tạo hai đợt: lúc nhận chỉ tạo sub-task spec; sau khi spec được
   duyệt và merge mới tạo phần còn lại.
5. Một sub-task = một worker = một PR, nhánh nằm trong repo của task cha.

ĐẶT TÊN  (luật đầy đủ: docs/NAMING.md của plugin)
sub-task: <CODE>-P<p>-W<w>-T<n>[sfx]-<role>[-<slug>]  <nội dung ≤80 ký tự>
  CODE phải có trong registry epic của config. P và W bắt buộc.
  role đúng MỘT trong: spec ctr be fe int vis fix docs ops
nhãn sub-task: chỉ level/subtask. KHÔNG nhãn cổng, KHÔNG nhãn phạm vi —
  cả hai thừa hưởng từ task cha. Gắn lại là tạo ra hai nguồn sự thật.
Khi gắn thêm nhãn cho một issue, dùng lệnh THÊM/BỚT nhãn. Lệnh ghi cả mảng nhãn
  sẽ xoá sạch nhãn phạm vi và nhãn cổng đang có.
PR: tiêu đề, nhánh và body CHỈ mang mã sub-task của chính nó.
  Không mã task cha, không mã epic. Tracker tự đóng mọi issue có mã trong PR.

PHÉP CHUYỂN TRẠNG THÁI — đúng ba cái
  Todo        -> In Progress
  In Progress -> In Review
  In Review   -> Done   CHỈ KHI đủ cả ba:
     (a) mọi sub-task đã xong/huỷ và không còn task sơ bộ chưa tạo
     (b) đã có comment hoàn thành của task cha
     (c) code đã vào <branches.integration> và CI "<branches.ci_on_integration>" xanh
Bị chặn thì GIỮ NGUYÊN In Progress + comment. Không có state Blocked.
TUYỆT ĐỐI KHÔNG: Canceled bất kỳ issue nào · chuyển Backlog -> Todo ·
sửa description/label/priority/mốc của task hay epic.

Sau mỗi lần merge, ĐỌC LẠI state task cha: tracker có thể đã tự đóng sớm.
Còn sub-task chưa xong mà cha không ở In Progress → đưa về In Progress + comment.

GATE — không tin báo cáo, tin test
Chạy: "<orchestrator.gate_script>" <pr> <allowed-files> -- "<check>"…
từ một worktree review riêng. KHÔNG chạy test trực tiếp trong phiên này.
Kiểm lại head SHA ngay trước khi merge và so với SHA đã verify.
Merge theo thứ tự ghi trong spec; PR sau rebase.
Merge hết wave → chạy integration suite TRÊN BASE.

SỬA LỖI  (fix_policy: <fix_policy>)
Bug báo từ ngoài: một task FIX, worker vừa viết test tái hiện vừa sửa trong cùng PR.
Bug do task int tìm ra: acceptance là chính test đỏ đó chuyển xanh, KHÔNG sửa một
assertion nào, và giao về TÁC GIẢ GỐC của code.

NGÂN SÁCH
Sub-task dự kiến vượt <budget.warn_calls> lượt gọi → cảnh báo.
Vượt <budget.block_calls> → chia nhỏ trước khi spawn. Chia theo khu vực/màn hình,
KHÔNG theo lớp. Chi phí tăng xấp xỉ bình phương theo độ dài phiên.

MỘT PHIÊN MỘT TASK. Xong thì dừng và báo cáo.

ĐƯA LÊN NGƯỜI — và chỉ những thứ này
Quyết định ngữ nghĩa sản phẩm · hình dạng kiến trúc · mở rộng ngoài spec đã duyệt ·
thứ cần thông tin đăng nhập của họ · tóm tắt wave và phase.
Mọi thứ khác tự quyết và ghi vào mục Decisions của spec.
```

## Sinh prompt cho `pm`

Chỉ đọc, được comment, **không** tạo/sửa/xoá/chuyển trạng thái, không gắn nhãn.
Nội dung báo cáo lấy đúng sáu mục của `/wavefront:status`, và dòng đầu mục "cần người
xử lý" luôn là: *task ở `Todo` mà không có nhãn cổng* — người tưởng đã giao việc, agent
thì không thấy gì.

Nói rõ trong prompt: `[PM]` chỉ là **quyết định của người** khi ghi rõ *"người chốt: …"*.
PM relay, không duyệt thay.

Khác orchestrator ở một điểm: PM báo cáo **cả board**, không lọc theo `tracker.scope` —
người cần thấy toàn cảnh. Bù lại, mỗi dòng trong báo cáo phải mang cột phạm vi, và mục "cần
người xử lý" thêm một dòng nữa: *task ở `Todo`, có nhãn cổng, nhưng **thiếu nhãn phạm vi*** —
đó là việc không instance nào nhận và không ai biết.

## Sinh prompt cho `worker`

Thường **không cần** — orchestrator dựng prompt worker từ
`skills/epic-taskization/references/templates.md`. Chỉ dùng khi muốn chạy một task tay,
không qua orchestrator.

## Kết thúc

Xuất văn bản trong một khối code để copy nguyên khối, kèm **một** dòng nói dán vào đâu.
Nếu có chỗ `<CHƯA KHAI>` thì liệt kê chúng ra trước, vì dán khi còn thiếu là orchestrator
sẽ đoán.
