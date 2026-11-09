# Port `design` — adapter nơi vẽ

Hợp đồng: `docs/PORTS.md §5`. Chỗ đặt file và luật đặt tên: `docs/DOC-TREE.md §4.2`.

## Ràng buộc không được vượt

**Worker không bao giờ đọc design từ kho gốc.**

Cùng một lý do với spec (`PORTS.md §3.1`): hợp đồng giao việc buộc worker đọc theo file trong
worktree. Thêm hai lý do riêng của design:

* Công cụ vẽ là **của harness**, không phải của repo. Phiên worker do orchestrator spawn
  không chắc có Artifact tool hay connector design, và token design hết hạn theo giờ
  (`adapters/orchestrator/ao-runbook.md`).
* Một task có closed file list. Design mà worker phải fetch thì không nằm trong list nào, nên
  không ai kiểm được nó đã đọc đúng bản nào.

Nên port này có ba chiều:

| Chiều | Việc | Luật |
|---|---|---|
| `create` | design ra đời | Claude vẽ trong kho gốc (Artifact), hoặc người đặt file vào kho tài liệu. Người duyệt ở đó |
| `export` | bản đã duyệt vào repo | **bắt buộc**, không phải tuỳ chọn. Có `sha256` để `verify` |
| `publish` | bản chốt ra ngoài cho người không vào repo | **uỷ quyền** cho adapter đang khai ở `storage.publish`: `local` ghi đĩa, `gdrive` đẩy lên Drive. Vào `03_Thiet-ke/<CODE>-P<n>/`. Design vốn đã nằm ở đó (`adapter: storage`) thì chiều này là **no-op** |

## Bảng hỗ trợ

`✓` = đã viết · `○` = chưa viết

| Adapter | Trạng thái | create | export | Cần gì | Ghi chú |
|---|:---:|:---:|:---:|---|---|
| **claude-artifact** | ✓ | ✓ | ✓ | Artifact tool + đăng nhập claude.ai | [`claude-artifact.md`](claude-artifact.md). Design type lưu nội dung thành **file đọc được**: `project/*.dc.html` |
| **storage** | ✓ | ✗ | ✓ | đúng thứ `storage.ingest` cần | [`storage.md`](storage.md). Design nằm trong **cây tài liệu**, cùng chỗ với hợp đồng. Adapter thật do `storage.ingest` quyết: `local` hay `gdrive`. `publish` thành no-op |
| **local** | ✓ | ✗ | — | — | design do người đưa thẳng vào `.wavefront/.../design/` bằng tay. Đường degrade, luôn chạy được |
| **figma** | ○ | ✗ | ✓ | connector Figma | chỉ `export` — Claude không vẽ trong Figma. Pin `nodeId`, không pin tên page |
| **claude-design** | ✗ | — | — | — | `claude.ai/design` bản độc lập **đóng cửa 14/12/2026**. Đừng viết adapter mới lên nó |

## Năm thao tác

| Thao tác | Chiều | Ghi chú |
|---|---|---|
| `create` | create | tạo canvas mới trong kho gốc, một đơn vị một canvas. Adapter chỉ đọc (`storage`, `figma`) **không có** thao tác này |
| `read` | create | liệt kê và đọc artboard hiện có |
| `export` | export | lưu vào repo + `design.yaml` (url, version, `sha256` từng file) |
| `verify` | export | so `sha256` bản repo với bản trong kho gốc → biết design đã đổi sau khi duyệt |
| `publish` | publish | giao bản đã export cho port `docs`, không gọi tool của riêng mình |

`verify` là thao tác đáng giá nhất và dễ bỏ nhất: người sửa canvas sau khi spec đã duyệt là
chuyện thường, và không hash thì worker âm thầm build theo bản cũ. Adapter không hash được
thì phải khai rõ ở phần "không làm được gì".

## Bốn khoá, đừng đọc chung

| Khoá | Trả lời câu | Ai dùng |
|---|---|---|
| `design.adapter` | design **đến từ đâu** — Claude vẽ, hay người đặt vào kho tài liệu | Claude khi tạo/đọc canvas |
| `design.source.via` | khi `adapter: storage`: lấy nguồn bằng adapter nào | luôn là `storage.ingest`, không khai adapter lần hai |
| `design.canvas.path` | bản worker đọc nằm đâu | luôn là repo, không có adapter |
| `storage.publish.adapter` | bản chốt **đẩy ra** đâu | port `docs` làm, port `design` chỉ giao hàng |

Nên một dự án vẽ bằng `claude-artifact` mà `storage.publish.adapter: gdrive` thì design chốt
lên Drive; đổi sang `local` thì nó xuống đĩa. Không sửa gì trong khối `design`.

Và một dự án `design.adapter: storage` với `storage.ingest.adapter: gdrive` thì design **sống**
trên Drive: không ai duy trì bản thứ hai bằng tay, `export` là một lệnh, và `publish` không
còn việc gì để làm. Đổi storage sang `local` thì cùng cấu hình đó chạy trên đĩa.

## Viết một adapter mới

1. Bảng hỗ trợ ba chiều + thao tác nào không làm được
2. Cách lấy `sha256` ổn định — hash **file đã export**, đừng hash bản render
3. Ánh xạ "một đơn vị = một canvas": đơn vị là PHASE hay EPIC, và vì sao
4. Phần "không làm được gì" — nhất là: công cụ này có mặt trong phiên worker hay không
