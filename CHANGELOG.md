# Changelog

> 0.2.2 … 0.4.1 khong co muc rieng o day; xem `git log`.

## 0.6.0 — 2026-11-09

### Them — design song trong cay tai lieu (`design.adapter: storage`)
Truoc ban nay enum `design.adapter` chi co `claude-artifact | local | figma` — toan la cong
cu VE. Du an co design tren Drive khong co gia tri nao dung: khai `claude-artifact` la khai
mot kho goc khong ton tai, va chuyen do chi lo ra luc giao viec.

- `design.adapter: storage` — design nam trong cay tai lieu, canh hop dong va CTKT. Adapter
  that do `storage.ingest` quyet (`local` hay `gdrive`), khoi `design` **khong** khai
  adapter lan hai. Day la chieu nguoc cua `design.publish.via: storage.publish` da co.
- `design.source.via: storage.ingest` + `design.source.folder`. Phan giai: `gdrive` ->
  thu muc con duoi `folder_id`; `local` -> duong dan tren dia (`storage.ingest.path` la noi
  snapshot ha canh, **khong** phai goc nguon).
- `publish` thanh **no-op** khi adapter la `storage`: nguon va dich la cung mot thu muc.
  `<CODE>-P<n>` o hai noi phai trung nhau, lech thi moi lan publish de ra ban sao cua chinh no.
- `adapters/design/storage.md`; `03_Thiet-ke/{He-thong,<CODE>-P<n>}/` (DOC-TREE §4.2.1).
- `export` van **bat buoc**, va ly do doi: ban worker doc phai la ban DA DUYET co `sha256`,
  khong phai ban dang co tren Drive luc worker chay; va file worker fetch khong nam trong
  closed file list nao. Ly do "worker khong co connector" tut xuong hang ba va ghi ro la
  **chua kiem chung**.
- Task spec mang CA HAI: link/id kho goc cho nguoi mo xem, duong dan repo cho worker doc.
  Chi duong dan repo vao closed file list.
- `adapters/docs/gdrive.md`: them dong `image/*` + `application/pdf` — `exportMimeType` bo
  trong, `download_file_content` tra base64, hash bytes goc. Byte-exact vi khong phai file
  native cua Google. Day la duong `verify` cua design PNG.
- `/wavefront:init` hoi them cau Design; `/wavefront:audit` bat khoi `design` tro vao cho
  khong co — ba dang cua cung mot lop loi.

## 0.5.0 — 2026-11-09

### Them — pham vi quet cho board dung chung nhieu repo
Mot board, nhieu repo, mot instance orchestrator moi repo. Truoc ban nay khong co bo loc nao
nen cac instance lay viec cua nhau, va chuyen do chi lo ra khi worker da sua file o repo sai.

- `config.yaml` → `tracker.scope`: **mot** nhan pham vi dang `<nhom>/<gia tri>` (vi du
  `repo/auth`). Bo trong = board mot repo, khong loc.
- Ba luat (`docs/PORTS.md §1.5`, `docs/NAMING.md §5.1`): thieu nhan -> **khong instance nao**
  lay · nhan cua repo khac -> bo qua · nhan lech voi repo dang dung -> dung + comment,
  **khong** tu sua nhan.
- Nhan pham vi chi o tang `task`. Epic khong quyet dinh repo; sub-task thua huong.
- Chot thu hai sau `In Progress`: moi duong dan trong "Dau vao da co" phai ton tai trong repo
  nay. Chot mot bat loi cua bo loc, chot hai bat loi cua nguoi.
- `work-item.schema.json`: them `scope` — ten nhan **day du**, de so nguyen van voi config.
- `name-check.mjs`: task thieu nhan pham vi hoac mang >1 -> ERROR; epic/sub-task mang -> WARN.
- `/wavefront:brief`: khoi QUET VIEC mang dieu kien pham vi + cach bao khi khong co viec;
  `tracker.scope` trong thi **bo han** khoi do khoi prompt thay vi de `<CHUA KHAI>`.
- `/wavefront:audit`: hai luot lay (trong pham vi -> kernel; ca board tang task -> tim task
  thieu nhan). Them hai dong muc *chay mau*.
- `/wavefront:init` hoi them mot cau bat buoc; `/wavefront:status` bao ca board kem cot pham vi.
- `adapters/tracker/linear.md`: `list_issues.label` la **mot string**, khong AND duoc hai
  nhan — loc pham vi phia server, loc cong trong bo nho. Kiem chung tren board that 09/11/2026.
- Sua san: `set_labels` doi sang `addLabels`/`removeLabels`. `save_issue(labels: [...])` thay
  ca bo nhan, nen moi lan gan them nhan la xoa sach `repo/*` va `gate/*`.
- Eval case thu bay: `scan-scope`.
- Quyet dinh: `docs/DECISIONS.md` D-17, gom ca ba phuong an da can va vi sao khong chon.

## 0.2.1 — 2026-10-15

### Sua — bo eval
Lan chay dau do gan nhu khong do duoc gi, vi bon loi trong chinh bo eval:
- thieu fixture: cac case lam viec tren file khong ton tai -> them `scaffold.sh` + `case.yaml`
  cho ca bon case;
- `allowed_tools` trong frontmatter **khong du** — runner con phai duoc cap `--allow-tools`
  o dong lenh, nen Bash bi giu lai va grader `tool_used: Bash` khong the nao pass;
- `max_turns` qua thap (browser-guard: 4 turn cho 4 lenh shell + bao cao);
- grader `khong-tu-chia` de pass bang cach khong lam gi, nen nhanh KHONG co plugin dat 1.00.

### Ghi nhan
- `skill-fired` bao `Skill called 0x` o 3/3 run co plugin. Hook `SessionStart` tiem duoc
  van ban chi thi nhung van ban khong dam bao mot loi goi tool. Chua ket luan duoc vi fixture
  cung thieu; case `taskization-fire` gio co spec day du de tach hai nguyen nhan.
- `evals/README.md` ghi lenh chay dung kem ly do tung co.

## 0.2.0 — 2026-10-15

### Phat hanh
- `marketplace.json`: plugin tu lam marketplace cho chinh no, nen `claude plugin install`
  chay duoc. Truoc day README huong dan cai o scope user nhung khong co marketplace nao —
  loi chan that, vi phien do harness spawn chi thay plugin khi cai o scope user.
- `LICENSE`, `CHANGELOG.md`.

### Them
- `hooks/`: `SessionStart` tiem chi thi tu `.wavefront/config.yaml` (tu nhan dien repo);
  `PreToolUse` cuong che thu bac cong cu browser.
- `schemas/work-item.schema.json`: envelope chuan cho port tracker. Ba truong mang **hanh vi**
  chu khong chi mang du lieu: `tier`, `state`, `tracker.auto_close_on_pr_merge`.
- Ba skill bu vao khoang trong discovery: `requirements` (R1..Rn co nguon), `surfaces`
  (feature matrix + shared surface + registry epic), `acceptance` (tieu chi co so).
- `skills/surfaces/references/borrow-fallback.md`: ban rut gon cho 5 buoc muon skill ngoai.
- `commands/brief.md`: sinh prompt moi cho orchestrator tu config.
- `evals/`: bo eval cho phan tat dinh.
- `templates/`: `browser-tools.md`, `MANIFEST.yaml`, `epic.md`, `invariants.md`,
  `decisions.md`, `traceability.csv`.
- `docs/DECISIONS.md`: ly do thiet ke dang ADR.

### Doi
- `epic-taskization` **trung tinh harness hoan toan**. Phan rieng AO roi khoi skill ve
  `adapters/orchestrator/ao-runbook.md`. Prompt worker dung placeholder
  `<REPORT COMMAND>` / `<FALLBACK CHANNEL>` do adapter dien.
- `adapters/` chia thanh ba port: `tracker/` `docs/` `orchestrator/`, moi port mot README
  kem bang ho tro.
- Khoa mo guard browser doi tu toan cuc sang **theo phien + TTL 30 phut**. Ban cu lam mot
  worker mo khoa la tat guard cho moi worker, va treo lai neu worker chet truoc khi don.
- Rule 3 va 13 trong `lessons.md` tong quat hoa, vi du cu the tro ve so bat bien cua epic.
- Bo canh bao milestone khoi `name-check` (milestone khong bat buoc).

### Sua
- `name-check.mjs`: bo doc registry dung `\Z` — khong ton tai trong regex JS — nen khoi
  `epics:` khong bao gio doc duoc va luat "CODE phai co trong registry" **khong chay**.
- `name-check.mjs`: `<CODE>-...-ctr-fix` lot qua vi `fix` bi hieu la slug; gio slug trung
  ten role la ERROR.
- `wf-context.sh`: comment cuoi dong YAML lam vo ba truong khi parse.
- README: bo hai link chet tro den tai lieu da xoa.

## 0.1.0 — 2026-10-13
Ban dau: hai command `init`/`add`, ba script kernel, whitepaper, quy chuan dat ten,
cay tai lieu, hop dong port, 19 rules da phan loai.
