# T3 Code orchestration runbook

Đi kèm `t3.md` (phần ánh xạ port). File này nói **kiến trúc**: bốn workflow, thread điều
khiển, luật chống deadlock, giới hạn song song theo repo, đường chuyển từ `ao` sang, và luật
ghim phiên bản.

Workflow mẫu: `t3/wavefront.ts`. Nó trung tính dự án — không hardcode tên công ty, đường dẫn
repo, model hay nhánh; mọi tham số đến từ `.wavefront/config.yaml` của repo, từ store của T3,
hoặc từ payload của run.

> **Nguồn sự thật của file này** là một bộ workflow đang chạy live trên một dự án thật (6
> workflow, một client tracker riêng, tên repo và tên công ty trong code). `t3/wavefront.ts`
> là bản đã rút phần riêng ra sau hai cái seam bắt buộc (bản đồ repo, module tracker) cộng một seam tuỳ chọn (spec lint). Mọi luồng dưới
> đây đã chạy thật **ở bản gốc**; bản rút thì **◐ chưa chạy end-to-end** — hai seam đó là
> phần mới.

---

## 1. Bốn vai, bốn workflow

```
người ──> thread điều khiển (thread THƯỜNG, người đọc được)
              │  shell: t3 workflow start / show / questions / signal / cancel / store
              v
          dispatch ──┬──> classify ──> (epic)        mỗi 5 phút, chế độ dry|live|pause
     (nhận item đã   ├──> epic ──> plan ──> CỔNG NGƯỜI ──> wave ──> gate wave
      qua cổng)      └──> task  (một item, một PR)   × n, giới hạn theo pool của repo
```

| Workflow (tên thật) | Một run là | `key` |
|---|---|---|
| `wavefront-dispatch` | một lượt nhận việc | trigger tự đặt; chạy tay: `dispatch-<ngày>-<n>` |
| `wavefront-classify` | một item, một lần phân loại | `classify:<mã>` |
| `wavefront-epic` | một task cha (một epic hoặc một phase) | `epic:<mã>` |
| `wavefront-task` | một item, một PR | `task:<mã>:<lần>` |

Bốn định nghĩa nằm **cùng một file** và export cùng một mảng — `T3.start` nhận *định nghĩa*,
không nhận tên, và hai workflow trùng tên trong hai file là lỗi `defined twice`.

**Tiền tố `wavefront-` là bắt buộc**, không phải thẩm mỹ. Tên workflow dùng chung một không
gian trên cả server, và `dispatch` · `task` · `epic` · `classify` · `daily` · `janitor` là
những cái tên ai cũng đặt: trên máy kiểm thử đã có sẵn đúng sáu cái tên đó, của một bộ
workflow khác. Đặt trùng thì `defined twice`, và cái vỡ là bộ workflow của người khác.

### 1.1 Luật verify — "lỗi có sẵn" phải chứng minh được

Mọi brief (code, fix, sửa CI) mang cùng một luật, vì nó là chỗ worker hay tự cho mình điểm:

> `verifyPassed = true` khi verify xanh, **hoặc** mọi lỗi còn lại đều đã có sẵn trên nhánh
> đích — và chứng minh bằng cách chạy **đúng lệnh đó** trên `origin/<base>`, liệt kê chúng
> trong report. Lỗi **mới** do thay đổi của worker thì `verifyPassed = false`.

Không có nửa sau thì "lỗi có sẵn thôi" là câu nói cửa miệng để một PR đỏ đi qua. Đây cũng là
luật mà `templates.md §1` đã đòi — adapter chỉ nhắc lại cho worker của T3 vì brief là tất cả
những gì nó có.

---

## 2. Chuyển từ `ao` sang `t3`

T3 **thay hẳn** `ao`, không có giai đoạn hai dispatcher cùng chạy: hai dispatcher cùng quét
một board thì cùng một item bị nhận hai lần, và cả hai đều đúng theo luật của mình.

Thứ tự, không đảo:

1. **Dừng dispatcher cũ trước.** Cách dừng là của `ao` (trên dự án nguồn: một file
   `dispatch.pause`). Kiểm là nó đã dừng thật, không phải là đã sửa config.
2. **Cài workflow** theo §10, với `dispatch` ở chế độ `dry`:
   ```bash
   t3 workflow store set wavefront.dispatch.mode '"dry"'
   ```
3. **Chạy dry vài lượt** (trigger tự chạy, hoặc `t3 workflow start wavefront-dispatch`), rồi
   **đối chiếu**: danh sách item mà dry chọn phải khớp với danh sách mà dispatcher cũ sẽ
   chọn. Lệch một item nào thì tìm lý do trước khi đi tiếp — lý do nằm ở
   `~/.t3/wavefront-state/dispatch-last.json`.
4. **Bật live**: `t3 workflow store set wavefront.dispatch.mode '"live"'`.
5. Muốn dừng sau đó: `'"pause"'`. Nó dừng dispatcher mà **không** xoá trigger, nên không mất
   lịch và không phải sửa file workflow (sửa file thì phải mở lại app — §10).

Chế độ `dry` cũng là cách rẻ nhất để kiểm một thay đổi luật quét: nó đi qua toàn bộ bước
`scan` và ghi lý do bỏ qua của từng item, mà không khởi một run agent nào.

---

## 3. `dispatch` — ranh giới với cổng của người

Đây là chỗ T3 dễ phá cổng `Backlog → Todo` nhất, nên luật chặt hơn những phần khác. Ranh giới
**chính xác** (không phải "dispatch không bao giờ ghi tracker"):

**Được:**

* quét tracker trên trigger 5 phút, qua port `tracker` (seam 2), đọc hai trạng thái
  `backlog` + `todo`;
* nhận một item ở `todo` đã mang cổng `agent-ready`, không cổng chặn, blocker xong hết, nhãn
  phạm vi đúng bằng `tracker.scope` của repo đang đứng;
* **nhấc `backlog → todo` đúng một trường hợp**: item đã mang cổng `agent-ready`, nằm ở
  `backlog` **vì nó có blocker**, và mọi blocker đã xong. Đó không phải mở cổng — người đã mở
  nó khi gắn `agent-ready`; blocker chỉ là thứ tự.

**Không được:**

* nhấc một item ở `backlog` mà **không có blocker** — đúng cái cổng của người, không bao giờ;
* nới điều kiện để có việc làm;
* sửa nhãn. Lệch phạm vi thì comment rồi dừng (`docs/PORTS.md §1.5`).

Item mới cũng ra đời từ workflow ở hai chỗ, và cả hai đều có lý do riêng:

| Chỗ | Trạng thái lúc tạo | Vì sao không qua cổng người |
|---|---|---|
| `epic` tạo task của wave 1 | `todo` | **người vừa duyệt plan** ở cổng `T3.ask("plan")` ngay trước đó. Mọi wave sau nằm `backlog`, chờ blocker |
| `epic` tạo item FIX khi gate wave đỏ | `todo` | nó sinh từ một gate đỏ của chính epic đó, không phải việc mới. Nó chặn wave sau |
| `task` đẩy P2 thành DEBT | `backlog` + cổng `needs-human` | là việc **mới**: phải qua cổng người |

Item bị loại đi vào danh sách `skipped` kèm lý do, mỗi lượt — xem §8.

---

## 4. `classify` — ai quyết taskization

Một item ở `todo` chưa biết là làm xong trong một PR hay cần chia. Trước khi tốn một model
đắt để thử, chạy một run `classify` bằng **model rẻ** (`orchestrator.t3.classify_model`, mặc
định tier rẻ nhất), **chỉ đọc**.

Chạy khi: item thiếu `tier`, **hoặc** spec gợi ý việc lớn (dòng `Model: plan`, `Size: L/XL`).

Ba kết quả:

| Kết quả | Workflow làm gì |
|---|---|
| `task` | ghi vào state, để `dispatch` không phân loại lại; lượt sau nhận bình thường |
| `epic` | comment lên item, `T3.start` workflow `epic` (key `epic:<mã>`) — **plan vẫn chờ người duyệt** |
| `unsure` | đặt cổng `needs-human` + hỏi owner. Không đoán |

Kết quả lưu vào file state (`classified.json`), nên mỗi item chỉ tốn một run classify.

**Đường thứ hai vào taskization: `needsSplit`.** Agent code trong `task` đánh giá quy mô
**trước khi sửa gì**. Việc phải chạm nhiều repo, phải tách nhiều PR, hoặc quá lớn để làm an
toàn trong một PR → nó **không sửa gì**, trả `needsSplit=true` + `splitReason`. Workflow khi
đó: comment hỏi owner trên tracker → `T3.start` workflow `epic` (key `epic:<mã>`) → `T3.stop`.

Hai đường đó đều dẫn vào `epic`, và `epic` vẫn dừng ở cổng plan. Không có đường nào để một
epic tự chia rồi tự chạy.

Câu hỏi từ workflow đi hai đường, chọn bằng `orchestrator.t3.ask_channel`
(`tracker | t3 | both`):

* comment trên tracker có `@mention` owner — đường `<FALLBACK CHANNEL>`;
* `T3.ask` trong T3, trả lời ở UI Workflows hoặc `t3 workflow questions` / `signal`.

> **Gotcha:** tracker không báo cho chính người viết comment. Comment bằng key của owner thì
> `@mention` owner không thành thông báo. Muốn nó thành thông báo thật thì phải comment bằng
> key của **một tài khoản bot riêng**.

---

## 5. `epic` — một task cha

```
plan ──> cổng plan ──> tạo item + blocker + nhánh epic ──> wave 1 ──> gate wave 1 ──> … ──> PR vào integration
         (ask|auto)                                      (chờ item done)   (fix vòng ≤3)      (NGƯỜI merge)
```

**`plan`** là một bước agent chạy skill `wavefront:epic-taskization`, model tier `strong`, trả
kế hoạch theo schema: danh sách wave, mỗi wave danh sách subtask, mỗi subtask có key, title,
phạm vi, loại, **model tier** (tên tier, không phải slug), spec đầy đủ, `dependsOn`. Agent
**chỉ lập kế hoạch**, không viết code, không tạo item.

**Cổng plan** — `orchestrator.t3.plan_gate`:

* `ask` → `T3.ask("plan-<vòng>", { choices: ["approve", "revise", "stop"] })`. Run chuyển
  `waiting`; người trả lời từ UI Workflows, hoặc:
  ```bash
  t3 workflow questions --json
  t3 workflow signal --run <runId> --wait plan-1 '{"choice":"approve"}'
  ```
  `revise` đi kèm lý do bắt buộc (`requireReason: true`) và gửi lại chính thread planner.
* `auto` → tự đi tiếp **chỉ khi** số subtask `<= orchestrator.t3.auto_below`. Vượt ngưỡng thì
  rơi về `ask`, không bao giờ im lặng đi tiếp.

**Tạo item** là bước idempotent: mỗi key task ghi vào một file state ngay sau khi tạo, nên một
replay không tạo item lần hai. Bản `dryRun` ghi file riêng (`.dry`), để id giả không bao giờ
lẫn vào file live. Blocker dựng theo `dependsOn` **và** theo wave (mọi task wave trước chặn
mọi task wave sau). Một nhánh epic cho mỗi phạm vi, mọc từ `origin/<nhánh tích hợp>`.

**Theo wave**: đếm số item của wave còn mở, rồi `T3.wait` trên channel `item-done` (workflow
`task` phát `T3.signalAll` khi đóng item) với timeout 30 phút — hết timeout thì đếm lại, nên
một signal bị mất không làm treo wave.

**Gate wave**: một bước agent cho mỗi phạm vi, model
`orchestrator.reviewer.strong` **đọc từ config của repo đó trên nhánh epic**, trong
`{ type: "root" }`: nó tự tạo worktree tạm từ nhánh epic, chạy `verify.integration`, đối chiếu
tiêu chí hoàn thành của epic, rồi xoá worktree tạm. Đỏ → tạo item FIX (`todo`, chặn wave sau),
chạy lại gate; tối đa 3 vòng, hết vòng thì `T3.stop`, **không** đi tiếp.

**Đóng epic**: PR nhánh epic vào nhánh tích hợp, mỗi phạm vi một PR. **Người merge** — đó là
PR to nhất của cả epic.

---

## 6. `task` — một item, một PR

```
claim ──> code ──> review ≤3 (fix giữa các vòng) ──> PR ──> CI (≤2 lần sửa) ──> cổng merge ──> đóng item
```

**claim** đọc config trên `origin/<base>` và quyết mọi tham số của run: tier (dòng `Model:`
trong spec), chế độ (`feature | bugfix | rework`), base (nhánh epic nếu có trên origin, không
thì `branches.integration`), model coder/reviewer/pr-writer, lệnh verify, pool, luật merge.
Item không đúng một nhãn phạm vi đã biết, hoặc không ở `todo`/`in_progress` → `T3.stop` ngay,
không sửa gì.

| Chế độ | Workspace | Khi nào |
|---|---|---|
| `feature` | `{ type: "worktree", baseRef: base, branch, startFromOrigin: true }` | mặc định |
| `bugfix` | như trên | item loại bug / kind `FIX`. Brief đòi test tái hiện đỏ trước |
| `rework` | `{ type: "worktree", baseRef: branch, branch: "<branch>-r<lần>" }` | item mang cờ `rework`: người duyệt trả lại |

**review** là agent khác (tier `reviewer`), chạy trong `{ type: "existing_worktree" }` của
worktree code — không checkout lại, không build lại. Phát hiện chia P0/P1/P2; P0/P1 còn mở →
một vòng `fix` **trên chính thread code** (`T3.agent({ thread })`), tối đa 3 vòng. P2 còn lại
thành DEBT, chép nguyên văn vào body PR và thành item mới ở `backlog`.

Dạng workspace thứ ba là `{ type: "root" }` — chạy thẳng trong thư mục project. **Không dùng
cho task song song**: mất cách ly, và `worktree_isolation: true` của adapter này chính là nhờ
hai dạng trên. Lệnh cài đặt khi một worktree mới ra đời thì khai ở `t3.json` của project
(`runOnWorktreeCreate`), để brief không phải dặn lại.

Prompt worker dựng từ `skills/epic-taskization/references/templates.md`, với bốn substitution
của `t3.md`. `returns` là schema của báo cáo. **Giá trị `returns` là báo cáo**, không có kênh
thứ hai.

### 6.1 Bước PR: script cộng một model rẻ

Không chạy tiếp thread code để mở PR nữa — thread đó đắt (model tier của task) và ngữ cảnh đã
dài, mà viết title/body PR thì **không cần ngữ cảnh code**. Ba bước:

| Bước | Là gì | Làm gì |
|---|---|---|
| `pr-push` | script | worktree sạch → `git push -u origin HEAD:<branch>`. Bẩn hoặc push lỗi → trả `ok: false` |
| `pr-text` | agent, **model rẻ** (`pr_writer_model`), **thread mới**, `existing_worktree` | chỉ đọc `git log`, `git diff --stat`, `review/round-*.md`; trả `{title, body}`. Không sửa file, không push, không gọi `gh` |
| `pr-open` | script | `gh pr create --body-file`. Chế độ rework: `gh pr comment` lên PR cũ |

`pr-push` trả `ok: false` → **quay về đường cũ**: một bước `pr-fallback` trên thread code, tự
xử phần dở rồi push và mở PR. Tên step là `pr-fallback`, **không** phải `pr-open` lần hai —
xem §7.

> **◐ Chưa kiểm:** tới 14:00 ngày 02/12/2026 chưa có run thật nào đi qua nhánh ba-bước này.
> Phần đã chạy thật là đường cũ (một bước agent trên thread code).

---

## 7. Tên step phải duy nhất trong một run

T3 **tạm dừng run** khi gặp hai step cùng tên. Lỗi thật đã gặp với `merge` và
`log/review.start`. Luật:

* bước trong vòng lặp mang hậu tố vòng: `review-<vòng>`, `fix-<vòng>`, `ci-<n>`,
  `ci-fix-<n>`, `wave-<k>-<lần>-check-<i>`;
* nhánh dự phòng mang **tên riêng**: `pr-fallback` chứ không phải `pr-open`; `merge-after-ask`
  chứ không phải `auto-merge`;
* một bước sinh theo dữ liệu thì tên mang chính dữ liệu đó: `start-task-<mã>`,
  `gate-w<k>-<lần>-<phạm vi>`.

Kiểm tĩnh trước khi cài:

```bash
node adapters/orchestrator/t3/lint-steps.mjs ~/.t3/workflows/wavefront.ts
```

Ngưỡng của nó: nó chỉ đọc tên **literal**, nên tên dựng bằng template (`review-${round}`) thì
nó bỏ qua và đếm riêng. Nó bắt được cái hay xảy ra nhất — chép một bước sang nhánh dự phòng
mà quên đổi tên — không bắt được mọi trường hợp.

---

## 8. `dispatch` không nhận việc thì xem ở đâu

Ba chỗ, theo thứ tự rẻ dần:

```bash
sed -n 1,40p ~/.t3/wavefront-state/dispatch-last.json   # lượt gần nhất: picked, promoted, skipped
t3 workflow list --status skipped                        # lý do nằm ngay trên dòng run
t3 workflow show <runId>                                 # từng bước + giá trị trả về của `scan`
sqlite3 ~/.t3/userdata/statev2.sqlite 'select * from workflow_triggers'   # trigger còn chạy không
```

**Run gọi `T3.skip` bị ẩn khỏi `t3 workflow list`** — đó là lý do một `dispatch` rảnh trông
như đã chết. Hiện lại bằng `--status skipped`. Vì vậy lý do bỏ qua phải nằm **trong message
của `T3.skip`**, không chỉ trong file log.

`workflow_triggers` có cột `trigger_id` và `next_at`; `next_at` là **giờ UTC** (một trigger
`daily("17:00")` giờ địa phương +07 hiện ra `10:00:00.000Z`).

Mỗi lượt, `dispatch` ghi lý do bỏ qua của **từng** item `todo`, kiểm theo đúng thứ tự này —
thứ tự quan trọng, vì lý do đầu tiên khớp là lý do được ghi:

1. đang có run;
2. thiếu cổng `agent-ready` (hoặc đang mang cổng khác);
3. chờ người;
4. bị chặn bởi X;
5. thiếu `tier`, thiếu nhãn phạm vi;
6. chờ classify;
7. lint spec thiếu mục nào — **chỉ khi** seam 3 (`wavefront.spec_lint`) đã khai; không khai
   thì lý do này không bao giờ xuất hiện;
8. cầu chì RAM;
9. pool code của phạm vi đã đầy.

---

## 9. Luật chống deadlock

`T3.agent({ thread })` **chặn cho tới khi thread đó xong lượt**. Hai cách chết, cùng một hình
dạng:

| Hình dạng | Vì sao chết |
|---|---|
| Workflow gửi vào một thread đang `t3 workflow show` trong vòng lặp chờ chính run đó | thread chờ run, run chờ thread |
| Thread điều khiển gửi tin vào thread code của một worker đang chờ gate | lượt của worker đã kết thúc; tin mới mở một lượt mới, nhưng kết quả gate thì đi đường khác |

Đường thoát: **`t3 thread send <threadId> <message>` (không `--wait`) bên trong một
`T3.step`** nói vào một thread mà không chờ nó. Dùng cho tin "việc đã rồi" (PR đã merge, dừng
poll). Cần worker *làm tiếp* thì vẫn phải `T3.agent({thread})`, và chịu chặn.

Bốn luật:

1. **Workflow chỉ gửi vào thread của worker nó sở hữu**, và chỉ để worker làm tiếp (vòng fix,
   sửa CI). Không bao giờ gửi vào thread điều khiển.
2. **Thread điều khiển không bao giờ đứng chờ đồng bộ một run.** Nó `start` rồi thoát lượt;
   người (hoặc lượt sau) đọc `t3 workflow show`.
3. **Mọi chờ của người đi qua `T3.ask`**, không qua tin nhắn. Workflow khai trước danh sách
   câu hỏi (`asks: { merge: "Merge PR?" }`); câu hỏi hiện ở UI Workflows và ở
   `t3 workflow questions`, trả lời bằng `t3 workflow signal`, và có timeout (mẫu dùng
   7 ngày). Hết timeout thì nhánh `timeout` phải xử lý, không được rơi vào mặc định "làm đi".
4. **`T3.signal` chỉ nhắm được run.** Không có đường đánh thức một thread từ trong workflow mà
   không chặn — nên đừng thiết kế luồng nào cần việc đó.

Mỗi `T3.agent` đặt `timeout` và `quiet` (ví dụ `timeout: "60 minutes"`, `quiet: "3 minutes"`),
để một worker đứng im vẫn kết thúc bằng một bước fail có lý do thay vì treo mãi.

---

## 10. Cài và ghim phiên bản

T3 Code **chưa có tài liệu chính thức** cho workflow. API là global `T3.*` trong file `.ts` ở
`~/.t3/workflows/`, thân hàm là Effect v4, và mọi điều trong `t3.md` lấy từ việc chạy thử trên
**v0.1.13**. Nên:

* ghi phiên bản T3 đã kiểm vào `CHANGELOG.md` của dự án mỗi lần nâng;
* nâng phiên bản T3 → **chạy lại các eval `t3-*`** trước khi giao việc thật, và kiểm lại từng
  dòng cờ năng lực trong `t3.md`;
* **sửa file workflow không nạp lại ngay** (đã kiểm: bump `version` xong vẫn chạy bản cũ sau
  40 giây; trong thử nghiệm phải mở lại app). Hệ quả: không sửa workflow giữa lúc một epic
  đang chạy.

> **Máy đã cài Wavefront thì KHÔNG cài mẫu này.** Có `~/.wavefront/` hoặc đã có
> `~/.t3/workflows/wavefront.ts` nghĩa là xưởng đang chạy bằng bản đầy đủ do app hoặc CLI
> `wavefront` đặt vào. Mẫu trùng đúng tên file đó: chép vào là **đè mất bản đang chạy**. Ở máy
> đó, cập nhật workflow bằng `wavefront t3 deploy`, đổi cấu hình bằng `wavefront`, và bỏ qua cả
> bảy bước dưới đây, kể cả `store set wavefront.*` (bản đầy đủ cũng đọc `wavefront.dispatch.mode`).

Luật cài cho máy **chưa có** Wavefront, theo đúng thứ tự — ba bước đầu để không làm vỡ việc của
người khác trên cùng server:

1. `t3 workflow list --status running` **và** `--status waiting`: còn run nào đang mở thì
   **đừng cài**. Nạp lại cần mở lại app, và mở lại app giữa lúc một epic đang chạy là cách
   chắc nhất để mất nó.
2. Đối chiếu tên: mẫu khai bốn tên có tiền tố `wavefront-`. Server đã có workflow trùng tên
   thì `defined twice`, và cái vỡ là bộ của người khác.
3. Lint tên step + self-check config:
   ```bash
   node adapters/orchestrator/t3/lint-steps.mjs adapters/orchestrator/t3/wavefront.ts
   node adapters/orchestrator/t3/check-config.mjs
   ```
4. Đặt các seam (xem đầu `t3/wavefront.ts`) — không có hai cái này thì mọi run `skip` hoặc
   fail với lý do rõ ràng, chứ không chạy trên dữ liệu rỗng:
   ```bash
   t3 workflow store set wavefront.repos '{"<phạm vi>":{"path":"/abs/path","gh":"org/repo"}}'
   t3 workflow store set wavefront.tracker_module '"/abs/path/wavefront-tracker.mjs"'
   t3 workflow store set wavefront.dispatch.mode '"dry"'
   # tuỳ chọn, seam 3: spec lint của plugin. Bỏ trống = không lint.
   t3 workflow store set wavefront.spec_lint '"/abs/path/scripts/spec-lint.mjs"'
   ```
   `t3 workflow store set <khoá> <giá trị JSON>` — giá trị là **JSON**, nên một chuỗi phải có
   nháy kép bên trong. Đường dẫn trong store phải **tuyệt đối**: server không expand `~`.
5. Chép mẫu, chỉ khi chưa có file nào ở đó, rồi **mở lại app**:
   ```bash
   dest=~/.t3/workflows/wavefront.ts
   if [ -e "$dest" ] || [ -e ~/.wavefront ]; then
     echo "đã có Wavefront: DỪNG, dùng wavefront t3 deploy"
   else
     mkdir -p ~/.t3/workflows && cp adapters/orchestrator/t3/wavefront.ts "$dest"
   fi
   ```
6. Chạy khô: `t3 workflow start wavefront-dispatch --key dispatch-thu-1`. Chế độ `dry` đi qua
   toàn bộ bước `scan` và dừng trước khi khởi run nào — nên nó kiểm được phần đắt nhất của cấu
   hình mà không tốn một token worker.
7. Rồi mới `store set wavefront.dispatch.mode '"live"'`, trên **một** work item trước.

`message_may_garble` và `stale_session_state` đều `false` ở adapter này — hai luật của `ao` mà
T3 không cần, và hai chỗ dễ sai nhất nếu ai đó chép runbook của `ao` sang.
`message_size_limit` thì **◐ chưa kiểm**: tới khi đo được ngưỡng, cứ giữ luật thận trọng của
`ao` (prompt dài ghi ra file, brief trỏ tới file).

### 10.1 Gotcha môi trường

* **PATH của server.** Server T3 có thể khởi động với PATH của GUI: không có Homebrew, không
  có `~/.local/bin`. Mọi `execFileSync` trong workflow phải truyền `env` có PATH đã bù, nếu
  không thì `gh`, `t3`, `python3` "không tồn tại" chỉ khi chạy từ workflow.
* **Không có parser YAML** trong runtime workflow. Parse `.wavefront/config.yaml` qua
  `python3` + PyYAML. Thiếu PyYAML là một điều kiện dùng, xem `t3.md §Điều kiện dùng`.
* **Không expand biến môi trường.** Server không expand `${CLAUDE_PLUGIN_ROOT}` hay `~`: mọi
  đường dẫn trong store và trong payload phải **tuyệt đối**.
* **Cầu chì RAM là macOS only** (`sysctl` + `memory_pressure`). Trên Linux thì đổi sang
  `/proc/meminfo`, hoặc bỏ cầu chì.

---

## 11. Hai workflow phụ (tuỳ chọn)

Không thuộc port `orchestrator`, nên **không** có trong `t3/wavefront.ts`. Dự án nguồn chạy
cả hai và cả hai đều đáng chép lại:

| Workflow | Lịch | Làm gì |
|---|---|---|
| `daily` | `T3.daily("17:00")` | báo cáo ngày: PR đã merge 24h, run đang mở, item thiếu nhãn. **Không dùng LLM** |
| `janitor` | `T3.daily("03:00")` | **chỉ báo cáo** các worktree mà PR đã merge/đóng. Không xoá gì |

`janitor` không xoá là có chủ ý: một worktree còn đó thì một run `paused` vẫn `resume` được.
Xoá tự động là cách mất một vòng fix đang dở.
