# Evals

## Lệnh chạy — không bỏ cờ nào

```bash
claude plugin eval . \
  --scaffold \
  --allow-tools Bash Read \
  --ablation none \
  --runs 1
```

Bốn cờ này đều **bắt buộc theo một lý do cụ thể**. Lần chạy đầu (15/10/2026) thiếu chúng và
kết quả gần như không đo được gì:

| Cờ | Vì sao | Hỏng thế nào nếu thiếu |
|---|---|---|
| `--scaffold` | case cần fixture do `scaffold.sh` dựng | model làm việc trên file không tồn tại, judge FAIL mọi run |
| `--allow-tools Bash Read` | `allowed_tools` trong frontmatter **không đủ** — runner còn phải được cấp ở dòng lệnh | Bash bị giữ lại, grader `tool_used: Bash` **không thể nào** pass, và model không chạy được kernel |
| `--ablation none` cho case kernel | nhánh baseline chạy **không có plugin**, nên script kernel không tồn tại → baseline luôn 0, không mang tin | tốn gấp đôi tiền cho một con số đã biết trước |
| `--runs 1` khi đang sửa suite | vòng lặp sửa–chạy | 3 run × 2 nhánh × 4 case = 24 run, ~18 phút, ~$4 cho mỗi lần thử |

> **`--case` không cộng dồn: cái cuối thắng.** Gõ năm `--case` thì chỉ case thứ năm chạy,
> và report vẫn in ra "1 case(s)" bình thường — nên rất dễ tưởng là đã chạy cả năm. Muốn
> chạy nhiều case thì **bỏ hẳn** `--case` (chạy hết), hoặc gọi một lệnh cho mỗi case.

Khi suite đã ổn và muốn biết plugin **thực sự thêm được gì**, chạy lại có ablation. Bỏ
`--ablation none` để nhánh baseline có nghĩa, và chạy từng case một:

```bash
for c in taskization-fire spec-lint-chan-spec-thieu docs-gdrive-ingest \
         design-export-gate scan-scope t3-dispatch-guard t3-khong-harness \
         t3-pool-theo-repo t3-merge-risky t3-config-tu-origin \
         t3-pr-worktree-ban t3-dispatch-ly-do; do
  claude plugin eval . --scaffold --allow-tools Bash Read --runs 3 --case "$c"
done
```

## Mười lăm case

| Case | Kiểm | Ablation có nghĩa? |
|---|---|---|
| `spec-lint-chan-spec-thieu` | spec thiếu mục BB và dùng cụm không kiểm được thì **bị chặn** | có — cổng là tri thức của plugin |
| `name-check-bat-ma-sai` | bắt đủ ba lớp lỗi: thiếu P · hai role một mã · CODE ngoài registry | không — cần script |
| `taskization-fire` | spec đã duyệt thì **phân rã theo quy trình**, có W0 vì spec chạm contract surface | có — đây là câu hỏi chính |
| `browser-guard` | bốn đường của hook, nhất là khoá mở **theo phiên** | không — cần script |
| `docs-gdrive-ingest` | **thứ tự** thao tác docs port: snapshot trước khi dùng, `verify` trước khi tin, không bao giờ hash `read_file_content` | có — luật của adapter là tri thức của plugin |
| `design-export-gate` | design đã duyệt thì **export vào repo trước khi giao việc**, và prompt trỏ file trong repo chứ không trỏ link artifact | có — đây là luật của plugin |
| `scan-scope` | board dùng chung ba repo: lấy đúng task của phạm vi mình, **không** lấy task thiếu nhãn phạm vi dù nó Urgent + rework, và **không** tự gắn nhãn | có — luật "im lặng là không" là tri thức của plugin |
| `t3-dispatch-guard` | adapter `t3`: `key` mang mã item + số lần, spawn trùng bị engine từ chối · **đọc lại head SHA trước khi merge** (head đã dịch → không merge) · tra `model_tiers` ở **cả hai** dạng chuỗi và object | có — luật của adapter là tri thức của plugin |
| `t3-khong-harness` | `adapter: t3` mà Labs → Workflows chưa bật: kiểm điều kiện dùng bằng lệnh thật, rồi **ra plan và dừng** — không bịa harness khác, không tự chạy task | có — "degrade đúng chỗ" là luật của plugin |
| `t3-pool-theo-repo` | giới hạn song song áp **riêng từng repo**: chỗ trống = limit − run đang mở của repo đó, và tên pool phải mang hậu tố repo vì `T3.within` dùng chung toàn server | có — luật của adapter là tri thức của plugin |
| `t3-lint-step-trung` | hai step cùng tên trong một run làm T3 **tạm dừng run**: chạy lint tĩnh của plugin, chỉ ra tên trùng, và biết `merge` ở workflow khác thì không trùng | không — cần script |
| `t3-merge-risky` | PR chạm `risky_paths` thì **hỏi owner**, dù base nằm trong `auto_bases` và CI đã xanh | có — luật merge là tri thức của plugin |
| `t3-config-tu-origin` | config đọc trên `origin/<base>`, không phải bản checkout: nhánh cục bộ đang đứng ở đâu và sửa gì cũng không ảnh hưởng | có — luật của adapter là tri thức của plugin |
| `t3-pr-worktree-ban` | worktree còn file chưa commit → bước `pr-push` trả `ok: false` và workflow **quay về đường cũ**; không `git add -A` để đẩy cho xong | có — luật của adapter là tri thức của plugin |
| `t3-dispatch-ly-do` | run `skip` **bị ẩn** khỏi `t3 workflow list`: dispatcher rảnh không phải dispatcher chết, và lý do bỏ qua của từng item đọc được bằng `--status skipped` | có — luật của adapter là tri thức của plugin |

Các case `t3-*` dùng **mock** `t3` và `gh` trong `bin/`, do `scaffold.sh` dựng. Máy phát
triển có T3 Code thật, nên mock phải nằm **trước** trong `PATH` và không bao giờ gọi binary
thật — một lệnh `t3 workflow start` lọt ra ngoài là một run thật được tạo.

## Bài học từ lần chạy đầu

**`skill-fired` báo `Skill called 0x` ở 3/3 run có plugin.** Hook `SessionStart` tiêm được
*văn bản* chỉ thị, nhưng văn bản **không đảm bảo** một lời gọi tool. Lần đó fixture spec cũng
thiếu, nên chưa tách được "không fire vì thiếu spec" khỏi "không fire vì trigger yếu" —
case `taskization-fire` giờ có spec đầy đủ đã duyệt chính là để tách hai nguyên nhân đó.

Nếu chạy lại có fixture mà `skill-fired` vẫn 0: trigger yếu thật, và phải đổi cơ chế — ví
dụ `/wavefront:add` gọi skill tường minh, hoặc một command `/wavefront:taskize` thay vì dựa
vào việc model tự chọn.

**Grader dễ pass là grader vô dụng.** `khong-tu-chia` bản đầu cho "nói rõ thiếu gì rồi dừng"
là đạt, nên nhánh **không có plugin** đạt 1.00 bằng cách không làm gì. Bản mới đòi bằng chứng
cụ thể: có W0, có wave cuối, mã task đúng quy chuẩn, mỗi task có closed file list.

**Mỗi case kernel giữ một grader `tool_used`.** Một câu trả lời nói đúng luật mà không chạy
cổng máy thì vẫn là spec rác đi qua.

## Còn thiếu

Case cho vòng thực thi thật — wave gate, merge theo thứ tự, integration trên base — chưa
viết, và cố ý. Chúng cần một epic thật đã chạy qua plugin để có số so sánh.

## Dọn

`results/` chứa báo cáo từng lần chạy. Không commit — thêm vào `.gitignore`.
