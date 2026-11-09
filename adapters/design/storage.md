# Adapter · design · storage

Hiện thực port `design` (xem `docs/PORTS.md §5`) cho trường hợp **design sống trong cây tài
liệu**, cạnh hợp đồng và CTKT — không trong một công cụ vẽ riêng.

Adapter nào giữ cây đó thì `storage.ingest` đã khai rồi: `local` là thư mục trên đĩa,
`gdrive` là thư mục trên Drive. **Khối `design` không khai adapter lần thứ hai.** Đây là
chiều ngược của `design.publish.via: storage.publish` đã có — một cho vào, một cho ra, cùng
một adapter.

Dùng adapter này khi: người vẽ bằng Figma/Sketch/Canva rồi xuất PNG/PDF vào thư mục dự án ·
khách hàng gửi wireframe qua Drive · không ai vẽ trong Claude.

## Cờ năng lực

```yaml
capabilities:
  claude_can_draw: false      # KHÔNG có `create` — adapter này chỉ đọc
  content_as_files: true      # design VỐN LÀ file, không phải nội dung của một app
  stable_hash: true           # hash bytes tải về
  export_image: n/a           # design ở đây vốn đã là ảnh
  version_token: none         # xem adapter storage; gdrive không trả revision
  available_in_worker: false  # xem "Vì sao vẫn phải export"
```

## Nguồn ở đâu — `design.source.folder` phân giải theo adapter của storage

| `storage.ingest.adapter` | `design.source.folder` nghĩa là |
|---|---|
| `gdrive` | tên thư mục con **dưới `folder_id`** của dự án. Ví dụ `03_Thiet-ke/` → đi từng tầng từ `folder_id` |
| `local` | **đường dẫn** trên đĩa: tương đối từ gốc repo, hoặc tuyệt đối. `storage.ingest.path` là nơi snapshot hạ cánh, **không phải** gốc nguồn — đừng phân giải theo nó |

Bên trong thư mục đó, hai loại:

```
03_Thiet-ke/
├── He-thong/            ← design system: token, bảng màu, component. MỘT cho cả software
│   └── tokens_v1.0.png
└── <CODE>-P<n>/         ← canvas của một phase. Đúng bằng chỗ `publish` hạ cánh
    ├── LevelManagement_v1.2.png
    └── LevelManagement-states_v1.2.pdf
```

`<CODE>-P<n>` **phải** trùng chỗ `design.publish` hạ cánh (`docs/DOC-TREE.md §4.2`). Trùng
thì `publish` thành no-op; lệch thì mỗi lần publish đẻ ra một bản sao của chính nó ở thư
mục khác, và `MANIFEST.yaml` có hai dòng cho một thứ.

Tên file theo `DOC-TREE §2` như mọi tài liệu khác. Thư mục con của một thư mục cấp một
dùng discriminator trần (`He-thong/`, `SG-P3/`), không mang tiền tố `NN_` — cùng luật với
`04_Nghiem-thu/<mốc>/`.

## Ánh xạ thao tác

| Port | Hiện thực |
|---|---|
| `create` | **không có.** Claude không vẽ ở đây. Cần Claude vẽ thì đó là adapter `claude-artifact` |
| `read` | liệt kê thư mục qua `storage.ingest`: gdrive = `search_files("parentId = '<id>' and trashed = false")`; local = đọc thư mục |
| `export` | tải bytes từng file về `design.canvas.path` trong repo + ghi `design.yaml` |
| `verify` | tải lại đúng danh sách trong `design.yaml`, tính lại `sha256`, so |
| `publish` | **no-op** — nguồn và đích là cùng một thư mục. Báo một dòng "bản chốt đã ở đó", **không** tạo bản sao |

`export` với gdrive là đúng hai lệnh của port `docs` (`adapters/docs/gdrive.md`): `search_files`
để liệt kê, `download_file_content` để lấy bytes. Không có lệnh nào riêng của port `design`
— đó là lý do adapter này chỉ gồm luật, không gồm tool mới.

## Vì sao vẫn phải `export` vào repo

Design nằm trên Drive mà worker đọc bản trong repo nghe như một bước thừa. Nó không thừa, và
lý do **không** phải là "worker có thể không có connector":

1. **Bản worker đọc phải là bản đã duyệt, không phải bản đang có trên Drive lúc worker
   chạy.** Người sửa file trên Drive sau khi spec đã duyệt là chuyện thường và không ai báo.
   `sha256` trong `design.yaml` là thứ duy nhất phân biệt được hai bản đó.
2. **Closed file list.** Task prompt trỏ đúng một đường dẫn, và đường dẫn đó nằm trong danh
   sách file đóng. Một file worker phải fetch thì không nằm trong danh sách nào — không
   kiểm được nó đã đọc đúng bản nào, và `gate.sh` không có gì để so.
3. Phụ, **chưa kiểm chứng**: phiên worker do orchestrator spawn chưa chắc có connector Drive.
   Connector first-party gắn với tài khoản claude.ai, nên **có thể** có. Kiểm bằng một phiên
   worker thật trước khi tin vào chiều nào. Dù có thì hai lý do trên vẫn giữ nguyên.

Task spec mang **cả hai**: `viewUrl` của Drive cho người mở xem, và đường dẫn repo cho worker
đọc. Đường dẫn repo là thứ vào closed file list.

## `design.yaml` — bản ghi của một lần export

```yaml
adapter: storage
via: storage.ingest
source_adapter: gdrive                   # chép lại để đọc file này là đủ hiểu
source_folder_id: 1riY70iFSZ9CecACzudl-khrZOrlJZTKQ
unit: SG-P3
exported_at: 2026-11-09
files:
  - path: LevelManagement_v1.2.png
    source: 03_Thiet-ke/SG-P3/LevelManagement_v1.2.png
    file_id: 1AbC…                       # gdrive: để `verify` khỏi tìm lại theo tên
    url: https://drive.google.com/file/d/1AbC…/view
    mime_type: image/png
    sha256: "…"
states:                                  # những state task `vis` phải kiểm
  - screen: LevelManagement
    cases: [empty, loading, 3-level, error]
```

`file_id` là bắt buộc với gdrive: tìm lại theo tên thì một lần đổi tên trên Drive là `verify`
báo mất file, trong khi nội dung không đổi.

`states` là thứ task `vis` đọc (`epic-taskization/references/templates.md §visual-verify-task`).
Không khai thì task `vis` tự đoán, và nó sẽ đoán ít hơn thực tế.

## Hash

Hash **bytes tải về**, không hash bản render và không hash mô tả do tool sinh ra.

Ảnh (`image/png`, `image/jpeg`) và `application/pdf`: `download_file_content` **bỏ trống**
`exportMimeType` → trả base64 của bytes gốc, giải base64 rồi hash. Byte-exact, vì đây không
phải file native của Google nên không có bước export nào xen vào.

**Không bao giờ** dùng `read_file_content` để hash: tool đó tự khai format của nó sẽ đổi
theo thời gian.

## Không làm được gì

* **Claude không vẽ.** Không có `create`. Muốn Claude vẽ thì `design.adapter: claude-artifact`.
* **`publish` không có việc gì làm.** Nguồn đã là cây tài liệu. Gọi `publish` ở đây mà vẫn
  ghi thì tạo bản sao của chính nó — adapter phải trả về no-op kèm một dòng giải thích.
* **Không có version token.** Drive không trả `revisionId` trong metadata, `etag` chỉ là mốc
  thời gian (`adapters/docs/gdrive.md`). Nên "bản nào" trả lời bằng **tên file có `v<M>.<m>`**
  và `sha256`, không bằng một id của kho gốc.
* **PNG/PDF đi vào git.** `export` ghi file nhị phân vào `.wavefront/epics/<CODE>/P<n>/design/`
  và nó được commit cùng spec. Thư mục design nặng là chuyện của người quyết (giới hạn số
  artboard, hoặc git-lfs), adapter không tự ý bỏ file nào.
* **`search_files` không đệ quy.** Đi từng tầng: `folder_id` → `03_Thiet-ke` → `<CODE>-P<n>`.
* **Eval qua mock**: `claude plugin eval` không mock được connector, nên eval của adapter này
  chấm thứ tự thao tác, không chấm connector.

## Cấu hình

```yaml
storage:
  ingest:
    adapter: gdrive
    folder_id: <id thu muc goc du an tren Drive>
    path: .wavefront/sources/

design:
  adapter: storage            # design nam trong cay tai lieu, khong co cong cu ve rieng
  source:
    via: storage.ingest       # KHONG khai adapter o day
    folder: 03_Thiet-ke/      # gdrive: thu muc con duoi folder_id. local: duong dan tren dia
  system:
    path: .wavefront/design/system/   # noi export he thong ha canh, trong repo
  canvas:
    unit: phase
    path: .wavefront/epics/<CODE>/P<n>/design/
  publish:
    via: storage.publish      # adapter = storage -> no-op, ban chot da o do
    folder: 03_Thiet-ke/
```

Khai `adapter: storage` mà `design.system.path` trỏ vào một đường dẫn không có trong repo
thì đó **không** phải lỗi cấu hình — đó là `export` chưa chạy. Chạy `export` trước khi giao
việc, đúng như với `claude-artifact`.
