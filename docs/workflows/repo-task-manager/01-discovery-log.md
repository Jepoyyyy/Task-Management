# Discovery Log: `repo-task-manager`

- **Status**: `FINAL`
- **Mode**: `greenfield`
- **Detected Stack**: `electron, react, vite, typescript, sqlite, nanoid`
- **Created**: `2026-12-21`

> `DRAFT` until every `K-*` row is `RESOLVED` or user-confirmed `N/A` **and** the user confirms the shared understanding summary. Only then set `FINAL`.

## Knowledge Coverage

> Roots of the grill design tree. See `references/discovery-checklist.md`.

| ID | Dimension | Status | Decisions |
|---|---|---|---|
| `K-01` | Problem & Motivation | `RESOLVED` | `D-001`, `D-002` |
| `K-02` | Actors & Roles | `RESOLVED` | `D-003` |
| `K-03` | Core Capabilities | `RESOLVED` | `D-004`, `D-005`, `D-006` (SUPERSEDED), `D-007`, `D-008`, `D-009`, `D-010` (SUPERSEDED), `D-025`, `D-032` |
| `K-04` | Primary User Journeys | `RESOLVED` | `D-011`, `D-012` (SUPERSEDED), `D-019` |
| `K-05` | Data & Entities | `RESOLVED` | `D-013` (SUPERSEDED), `D-014`, `D-017`, `D-018`, `D-027` (SUPERSEDED), `D-031` |
| `K-06` | Business Rules & Validations | `RESOLVED` | `D-015`, `D-016`, `D-018` |
| `K-07` | Edge Cases & Failure Modes | `RESOLVED` | `D-020` |
| `K-08` | Integrations & External Systems | `RESOLVED` | `D-021` (SUPERSEDED), `D-025`, `D-026` |
| `K-09` | Constraints & NFRs | `RESOLVED` | `D-022`, `D-023` |
| `K-10` | Scope & Non-Goals | `RESOLVED` | `D-008`, `D-024`, `D-025`, `D-027` (SUPERSEDED), `D-028`, `D-031`, `D-032` |
| `K-11` | Success Criteria & Metrics | `RESOLVED` | `D-029` |
| `K-12` | Release & Operations | `RESOLVED` | `D-030` |

## Decision Index

> Source of truth for Consistency Guard. Never silently override an `ACTIVE` decision.

| ID | Decision Summary | Rationale | Status |
|---|---|---|---|
| `D-001` | Pain utama: Kanselir sering lupa daftar task proyeknya, baik yang sudah selesai maupun yang belum selesai. | Konfirmasi langsung dari Kanselir sebagai akar masalah awal (`K-01`). | `ACTIVE` |
| `D-002` | Alasan berbasis repository: memungkinkan pengecekan task satu per satu per repository dan menampilkannya pada fitur **Board** (task selesai maupun belum selesai) agar proyek rapi dan tidak terlupa. | Tanpa keterikatan ke repository dan board terpusat, task per proyek terus terlupa dan sulit diaudit satu per satu (`K-01`). | `ACTIVE` |
| `D-003` | Single-user lokal eksklusif untuk Kanselir sendiri, tanpa login/auth/role, dan tidak dipublish ke publik. | Personal local tool dengan full akses langsung oleh Kanselir tanpa friksi autentikasi (`K-02`). | `ACTIVE` |
| `D-004` | Mode Hybrid: task dapat ditambah/dikelola langsung lewat UI app (tersimpan terikat ke repo & folder/path) sekaligus app melakukan auto-scan folder/file task yang sudah ada di repository agar langsung muncul di Board. | Memenuhi kebutuhan tambah task rapi sekaligus langsung membaca struktur/task existing di repository tanpa input ulang (`K-03`). | `ACTIVE` |
| `D-005` | Sumber Task & Explorer (Opsi B): Task item disimpan di database **SQLite** (gabungan task dari UI app + hasil scan checklist Markdown `- [ ]`/`- [x]` dari file `.md` repo), sedangkan file/isi folder kategori lainnya diindeks sebagai Folder Explorer / konteks yang bisa ditautkan ke task. | Mencegah Board dipenuhi file mentah sambil menjaga seluruh task tersimpan rapi di SQLite (`K-03`, `K-05`, `K-09`). | `ACTIVE` |
| `D-006` | Daftar final kategori folder default: 5 kategori bawaan (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents` dengan `.agents` sebagai nama utama) + 1 slot `Custom` yang bisa ditambah/di-map manual per repo, masing-masing memiliki alias deteksi otomatis. | Menghilangkan ambiguitas "dll" dan menyesuaikan dengan konvensi nyata di repo lokal Kanselir termasuk `.agents` (`K-03`). | `SUPERSEDED` |
| `D-007` | Task Coding mengizinkan input path relatif di dalam repo maupun path absolut ke folder/file kode di luar root repo utama (external code repo); Task Non-Coding otomatis membaca folder kategori yang ada di dalam root repository aktif. | Mendukung kondisi nyata ketika folder source code backend/frontend terpisah dari folder manajemen/assets/dokumentasi proyek (`K-03`). | `ACTIVE` |
| `D-008` | Multi-Repository masuk MVP v1: tabel `repositories` mendukung 1..N repository lokal sejak awal (bisa mulai dari 1 repo lalu tambah kapan saja), lengkap dengan switch per-repo di sidebar dan view "All Repositories" di Board. | Biaya desain skema multi-repo di awal sangat kecil dan menghindari refactor saat Kanselir menambah proyek baru (`K-03`, `K-10`). | `ACTIVE` |
| `D-009` | Board menggunakan 3 kolom status: `Todo` → `In Progress` → `Done` (Opsi B). | Memisahkan task yang belum dikerjakan, sedang dikerjakan, dan sudah selesai secara ringkas untuk penggunaan solo (`K-03`, `K-05`). | `ACTIVE` |
| `D-010` | Interaksi filesystem 100% Read-Only (Opsi A — 1-arah Repo → SQLite): aplikasi hanya membaca folder & checklist `.md` dari disk, tidak pernah memodifikasi file `.md` atau membuat folder di repo; seluruh data task, repository, dan relasinya disimpan di SQLite. | Menjaga repository Git Kanselir tetap bersih tanpa risiko perubahan file otomatis, dengan SQLite sebagai single source of truth state aplikasi (`K-03`, `K-05`, `K-06`). | `SUPERSEDED` |
| `D-011` | Saat Add Repository, `root_path` repository disimpan ke SQLite, dan setiap task memiliki identifier relasi (`repository_id` / badge repo) untuk menandai berasal dari repository mana. | Memastikan setiap task selalu jelas asal repository-nya baik pada tampilan per-repo maupun tampilan All Repositories (`K-04`, `K-05`). | `ACTIVE` |
| `D-012` | Pemindaian repository dipicu otomatis sekali saat Add Repository, lalu pemindaian ulang dipicu manual lewat tombol **"Rescan / Refresh"** di UI (Opsi A — tanpa background file watcher). | Lebih hemat resource Linux, bebas gangguan saat edit/git checkout, dan memberi kendali penuh pada Kanselir (`K-04`, `K-09`). | `SUPERSEDED` |
| `D-013` | Skema SQLite terdiri dari persis 4 entitas (`repositories`, `folder_mappings`, `tasks`, `repo_files_cache`) dengan semua primary key `id` menggunakan **NanoID**; field wajib saat tambah task hanya `repository`, `title`, `task_type`, dan `target_path`/`category` (field lain seperti `description`, `priority`, `due_date` opsional). | Menutup seluruh kebutuhan Board, path coding/non-coding, dan Folder Explorer secara lengkap tanpa `"dll"` dan tetap cepat saat input task (`K-05`). | `SUPERSEDED` |
| `D-014` | Kebijakan hapus & retensi (Opsi A): Hard Delete langsung dari SQLite dengan dialog konfirmasi (hapus repository ikut cascade hapus task, folder mapping, dan file cache miliknya di SQLite tanpa menyentuh file di disk); task `Done` disimpan permanen tanpa auto-purge. | Menjaga UI sederhana tanpa menu Trash/Archive tambahan sementara histori task selesai tetap bisa dicek kapan saja (`K-05`). | `ACTIVE` |
| `D-015` | Persist `D-004` & `D-005` + Aturan Rescan & Completion: App tetap membaca/mengimpor checklist dari file `.md` (termasuk output skill seperti `04-tasks.md`), namun Board dan sistem selalu membaca dari **SQLite**. Saat Rescan, SQLite selalu menang (hanya menambah checklist baru berdasar deduplikasi `repository_id + source_file + normalized_title`, tidak menimpa status yang sudah ada di SQLite). Status task diupdate ke `Done` di SQLite hanya saat task benar-benar selesai dan tidak ada revisi. | Mempertahankan integrasi baca file task `.md` dari workflow/skill sambil menjaga SQLite sebagai satu-satunya source of truth tampilan Board tanpa kehilangan status revisi (`K-06`). | `ACTIVE` |
| `D-016` | Validasi & batas angka scan: (1) `repositories.root_path` wajib direktori valid, eksis di disk, dan unik; (2) `tasks.title` wajib `1–200` karakter dan `target_path` pada Task Coding **wajib valid & eksis di disk** (strict, tidak boleh path invalid karena berkorelasi dengan agents); (3) transisi status Board bebas `Todo` ↔ `In Progress` ↔ `Done`; (4) batas scan: skip `.git`, `node_modules`, `dist`, `build`, `target`, `.next`, `__pycache__`, `.venv`, `vendor`, max kedalaman `6` level, max ukuran `.md` `1 MB`, max `5.000` entri file cache per repo. | Menjamin seluruh path coding siap dikonsumsi AI agents tanpa broken path sekaligus menjaga performa scan lokal (`K-06`). | `ACTIVE` |
| `D-017` | Skema SQLite diperbarui menjadi persis **5 entitas** (`repositories`, `milestones`, `folder_mappings`, `tasks`, `repo_files_cache`) dengan semua primary key `id` menggunakan **NanoID**, membentuk hierarki **`Repository (Project) → Milestone (Feature) → Task (poin pekerjaan kecil)`**. Menggantikan `D-013`. | Memisahkan level fitur (`Milestone`) dari poin pekerjaan atomik (`Task`) agar selaras dengan struktur workflow/skill dan mempermudah pelacakan progres per fitur (`K-05`). | `ACTIVE` |
| `D-018` | Relasi `Milestone` → `Task` (Opsi A): setiap Task wajib memiliki `milestone_id`; hasil scan `.md` otomatis dipetakan/dibuatkan Milestone berdasarkan nama folder/file `.md` (misal `docs/workflows/<slug>/04-tasks.md` → `<slug>`), task manual tanpa fitur khusus masuk Milestone default `"General"`; progres & status Milestone dihitung otomatis dari rasio Task `Done / Total` (`Completed` saat 100% `Done` dan total > 0). | Menghindari task yatim tanpa milestone dan memastikan progres fitur selalu sinkron otomatis tanpa update ganda (`K-05`, `K-06`). | `ACTIVE` |
| `D-019` | Change Spec `D-012` — **Lazy Auto-Scan saat klik project/repository**: saat Add Repository hanya simpan metadata & `root_path` ke SQLite tanpa scan di depan; ketika Kanselir mengklik Project A di sidebar, baru repository A di-load dan di-auto-scan (dengan tombol Refresh manual tetap tersedia saat project sedang terbuka). Menggantikan `D-012`. | Membuat startup & Add Repository tetap instan saat daftar proyek banyak karena hanya memindai repository yang sedang dibuka (`K-04`, `K-09`). | `ACTIVE` |
| `D-020` | Penanganan fail-safe edge cases: (1) `root_path` repo hilang → banner error + tombol edit path, data SQLite tetap aman; (2) `target_path` Coding hilang → badge `"Target path missing"`, task tidak dihapus; (3) file `.md` corrupt/permission denied/>1 MB → skip parsial + warning jumlah skip; (4) baris checklist dihapus dari `.md` → task di SQLite tetap dipertahankan dengan badge `"Source removed"`; (5) double-click Refresh / concurrent scan → lock per `repository_id`. | Mencegah kehilangan data SQLite akibat perubahan disk dan memastikan Board tetap dapat diakses saat sebagian file/folder bermasalah (`K-07`). | `ACTIVE` |
| `D-021` | Integrasi MVP v1 (Opsi A): murni lokal tanpa layanan cloud & tanpa credential eksternal — hanya **Local Filesystem** (read-only) + **Local HTTP REST API** (`127.0.0.1`) yang digunakan oleh UI sekaligus dapat dipanggil langsung oleh AI Agent / Skill lokal (baca task & PATCH status → `Done`), tanpa integrasi Git CLI/GitHub/Notion/Jira. | REST API lokal sudah dibutuhkan UI sehingga langsung bisa dimanfaatkan AI Agent/Skill tanpa kompleksitas cloud atau Git CLI (`K-08`). | `SUPERSEDED` |
| `D-022` | Platform & Tech Stack (Opsi C-1): **Electron Desktop App** (Linux) dengan Frontend **React + Vite + TypeScript + Tailwind/shadcn/ui** dan Electron Main Process **Node.js + TypeScript + Local HTTP REST API + SQLite (`better-sqlite3`) + `nanoid`**, mendukung native OS folder picker. | Memberikan pengalaman desktop app native dengan OS folder picker dan 1 bahasa TypeScript penuh tanpa perlu install dependency OS `webkit2gtk`, serta siap untuk embedded terminal (`K-09`). | `ACTIVE` |
| `D-023` | NFR, Keamanan, Budget & Deadline: startup window `≤ 3 detik`, Lazy-Scan repo (≤ 5.000 file, depth 6) `≤ 2 detik`, update status Board `< 100 ms`; Local HTTP API hanya bind `127.0.0.1`, Electron `contextIsolation: true` & `nodeIntegration: false`, filesystem repo read-only; budget `\$0` (open-source lokal); deadline fleksibel tanpa tanggal mati keras. | Target performa dan keamanan realistis untuk desktop Electron + SQLite lokal tanpa over-engineering (`K-09`). | `ACTIVE` |
| `D-024` | Penyesuaian Scope MVP v1 & Constraint Skill: **Embedded Terminal (`xterm.js` + `node-pty`)**, **Git Diff Review & Selective Commit (per task / per milestone)**, serta **Milestone 2 tipe (Workflow Milestone dengan tombol spawn CLI seperti `Discover` vs Quick/Fix Milestone tanpa workflow)** masuk **MVP v1**. Skill `wf-pipeline` yang ada saat ini **dilarang diubah** — wajib duplikasi ke skill baru jika butuh modifikasi. Deferred Fase 2: custom keyboard shortcuts, auto-backup DB. Non-Goals tetap: multi-user/auth, cloud sync/publish publik, auto-edit `.md` oleh app, real-time background watcher, integrasi Jira/Notion/Trello/GitHub API. | Embedded terminal dan Git diff/commit adalah penggerak utama alur kerja Milestone → Workflow CLI → Review MR-style → Commit; duplikasi skill menjaga plugin existing tetap aman (`K-09`, `K-10`). | `ACTIVE` |
| `D-025` | Change Spec `D-010` & `D-021` — Integrasi Lokal Terkendali: proses scan folder & `.md` oleh app tetap **100% read-only** dan tanpa layanan cloud/credential eksternal, namun app secara resmi mengintegrasikan (1) **Local HTTP REST API** (`127.0.0.1`), (2) **Git CLI lokal (`/usr/bin/git`)** untuk membaca `git status`/`git diff` (MR-style review) serta mengeksekusi `git add` & `git commit` hanya atas konfirmasi & commit message eksplisit dari Kanselir, dan (3) **Embedded PTY Terminal (`node-pty` + `xterm.js`)** untuk men-spawn AI CLI lokal di direktori repository saat tombol workflow diklik. Menggantikan `D-010` dan `D-021`. | Memungkinkan fitur Git Diff/Commit per task-milestone dan tombol spawn CLI workflow berjalan dengan aman sementara scan `.md` tetap read-only (`K-03`, `K-08`, `K-10`). | `ACTIVE` |
| `D-026` | Binary AI CLI & Auto-Close (Opsi A): Embedded Terminal menyatu di dalam window Electron dengan default CLI **`agy`** (`/home/jepoy/.local/bin/agy`, configurable di Settings jika ingin ganti ke `gemini`/`claude`), dan duplikat skill workflow memanggil callback Local HTTP API (`/api/workflow-sessions/:id/complete`) saat stage selesai agar app otomatis menutup panel terminal, kembali ke halaman Milestone, dan menjalankan Lazy-Rescan (plus tombol manual `"Close & Rescan"`). | `agy` sudah terpasang lokal di mesin Kanselir dan callback HTTP menjamin panel terminal otomatis menutup tepat saat stage selesai (`K-08`). | `ACTIVE` |
| `D-027` | Tahapan Workflow Milestone bersifat **configurable** (disimpan di tabel konfigurasi `workflow_stages` SQLite dengan ID NanoID): default preset awal berisi 8 stage duplikat (`Discover`, `Business Flow`, `Architect`, `Mockup`, `Project Task`, `Build`, `Verify`, `Ship`), dan Kanselir dapat menambah, mengedit, mengatur urutan, atau menonaktifkan stage, perintah CLI/skill, serta file artefak yang dicek sesuai kebutuhan. | Membuat engine workflow fleksibel untuk berbagai gaya proyek tanpa mengunci hardcoded stage dan tanpa mengubah skill `wf-pipeline` asli (`K-05`, `K-10`). | `SUPERSEDED` |
| `D-028` | Pemetaan Git Diff & Selective Commit (Opsi A): file berubah di Git di-auto-match ke Task berdasarkan `target_path` (exact file atau subfolder) + grup `"Unassigned Changes"`, menampilkan **task index / daftar file spesifik yang diubah per task**, lengkap dengan checkbox untuk commit per Task atau commit per Milestone dengan commit message dari Kanselir. | Memanfaatkan validasi `target_path` strict agar review MR-style terkelompok otomatis per task sekaligus transparan atas seluruh file & task index yang berubah (`K-06`, `K-10`). | `ACTIVE` |
| `D-029` | Kriteria Sukses & Kill Criterion (evaluasi 2 minggu): **Sukses** jika (1) 100% proyek lokal aktif terdaftar & status task bisa dicek dalam `< 10 detik` dari Board, (2) minimal 1 Milestone penuh sukses melewati alur end-to-end (task → Embedded Terminal workflow → auto-close & rescan → MR-style Git diff per task → selective commit), dan (3) nol kasus lupa task / salah path agent; **Kill criterion** jika setelah 2 minggu Kanselir masih lebih sering membuka file/terminal luar karena UI/scan lambat (`> 3 detik`) atau flow di dalam app menambah friksi dibanding terminal biasa. | Memberikan sinyal keberhasilan dan batas kegagalan yang terukur secara objektif (`K-11`). | `ACTIVE` |
| `D-030` | Rilis, Packaging & Operasional (Opsi A + Deliverable Windows Guide): single environment lokal Linux yang dioperasikan sendiri oleh Kanselir tanpa migrasi data lama; mendukung `npm run dev` + build lokal **Linux AppImage** (plus `.desktop` shortcut opsional); file SQLite persisten disimpan di direktori user data Electron (`~/.config/repo-task-manager/data.db` di Linux); serta setelah development selesai wajib menyertakan file panduan Markdown khusus bagi AI Agents (`docs/WINDOWS_PORTING_GUIDE.md`) untuk mem-port/transform aplikasi ke Windows (path normalization, `node-pty`/ConPTY, CLI binary detection, dan packaging Windows). | Memudahkan penggunaan harian langsung dari launcher Linux, menjaga data SQLite aman saat rebuild, dan menyiapkan transisi mulus ke Windows via agent (`K-12`). | `ACTIVE` |
| `D-031` | Change Spec `D-027` — **Workflow Stages 2-Level (Global Default + Per-Milestone Override)**: preset **Global** disimpan di `workflow_stages` sebagai default untuk seluruh Milestone; setiap Milestone dapat meng-clone preset Global ke `milestone_workflow_stages` untuk override independen (add/edit/reorder/toggle/delete) serta menyediakan tombol `"Reset to Global"`. Menggantikan `D-027`. | Menjaga default tetap konsisten secara global sambil memberi fleksibilitas kustomisasi stage per Milestone tanpa mengubah Milestone lain (`K-05`, `K-10`). | `ACTIVE` |
| `D-032` | Change Spec `D-006` — **Simplifikasi Foldering 3 Kategori (`WorkSpace`, `docs`, `Custom`) + Native Folder Picker Override**: 5+1 kategori lama diringkas menjadi 3 kategori (`WorkSpace`, `docs`, `Custom`). Ketiganya dapat di-override path-nya (subfolder relatif, root `.`, atau path absolut) memakai native OS folder picker yang langsung terbuka dari `root_path` repository aktif. Menggantikan `D-006`. | Mengurangi noise `"Not mapped"` di Folder Explorer dan memudahkan pemilihan folder override langsung dari folder root repository (`K-03`, `K-10`). | `ACTIVE` |

## Context & Problem Statement

- **Raw Initial Request**: Aplikasi Project Management Task agar rapi: membaca task berdasarkan repository milik user. Jika tugasnya berupa coding, user memberi tahu path-nya; jika bukan coding, aplikasi langsung membaca berbagai folder di repository dengan pemetaan folder default sendiri (Assets, workflow, Documentation, Code repo, agents, dll).
- **Problem**: Kanselir sering lupa daftar task proyeknya (baik yang sudah selesai maupun belum selesai) dan butuh tampilan **Board** berbasis repository agar bisa mengecek task satu per satu per proyek secara rapi. Tanpa ini, task terus terlupa dan progres per repo tidak terpantau.
- **Target Users / Actors**: Single-user lokal (Kanselir sendiri), tanpa sistem login/auth/role; tidak dipublish ke publik.
- **In-Scope**: Electron Desktop App lokal (`React + Vite + TypeScript + Tailwind/shadcn/ui + better-sqlite3 + nanoid`); Multi-Repository CRUD (native folder picker); Lazy Auto-Scan saat klik project (+ tombol Refresh); 5 kategori folder default (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) + `Custom` + Folder Explorer; hierarki 3-level `Repository → Milestone (Workflow / Quick) → Task`; import checklist `.md` 1-arah ke SQLite (SQLite menang); Board 3 kolom (`Todo`, `In Progress`, `Done`) + filter/search + All Repositories view; validasi ketat `target_path` Coding; Local HTTP REST API (`127.0.0.1`) untuk UI & AI Agent/Skill; Embedded PTY Terminal (`xterm.js` + `node-pty`, default `agy` configurable) + configurable `workflow_stages` (duplikat skill tanpa mengubah `wf-pipeline` asli) + auto-close & rescan via HTTP callback; MR-style Git Diff Review (auto-match `target_path` + task index/file berubah + `"Unassigned Changes"`) & selective Git commit (per task / per milestone).
- **Out-of-Scope (Non-Goals)**: Multi-user/login/auth/role, cloud sync atau publish ke publik, modifikasi/tulis balik otomatis ke file `.md` repo oleh app, real-time background file watcher, modifikasi langsung terhadap plugin `wf-pipeline` existing, integrasi cloud pihak ketiga (Jira, Notion, Trello, GitHub API). Deferred Fase 2: custom keyboard shortcuts, auto-backup DB terjadwal.

## Persistent Q&A Transcript

### `D-001`: Pain Utama — Lupa Status Task (`K-01`)
- **Question**: Masalah konkret apa yang paling bikin kerjaan Kanselir berantakan sekarang sampai tool task umum tidak cukup — dan apa dampak langsungnya jika aplikasi ini tidak jadi dibuat?
- **Recommended**: Pain utamanya adalah task proyek terputus dari struktur folder lokal repository sehingga buang waktu mencari file/path terkait dan task tidak sinkron dengan isi folder.
- **User Answer**: "Gua Lupa task Task gua, yang udah selesai maupun belom hehe"
- **Agreed Argument**: Masalah utama yang harus dipecahkan adalah hilangnya visibilitas terhadap task yang sudah selesai maupun yang belum selesai.

### `D-002`: Alasan Berbasis Repository & Fitur Board (`K-01`)
- **Question**: Kenapa untuk mengatasi lupa task (selesai vs belum) Kanselir memilih app yang langsung membaca struktur repository/folder, bukan sekadar checklist terpisah seperti Trello atau Notion — dan kerugian konkret apa yang terus terjadi kalau app ini tidak dibuat sekarang?
- **Recommended**: Karena seluruh hasil kerja hidup di dalam folder repository, jadi task yang terikat langsung ke struktur repo memudahkan pemantauan progres tanpa update di dua tempat.
- **User Answer**: "Karena Kalo Direpository, saya bisa cek 1 persatu dan saya juga bisa buat fitur board yang bisa munculin task yang ada mau yang kelar ato belum"
- **Agreed Argument**: Keterikatan langsung ke repository memungkinkan pengecekan task satu per satu per proyek serta menampilkan semua task (selesai maupun belum) dalam tampilan Board terpusat. (`K-01` RESOLVED; memunculkan cabang fitur Board untuk `K-03`/`K-04`.)

### `D-003`: Aktor Tunggal Lokal & Tanpa Autentikasi (`K-02`)
- **Question**: Apakah aplikasi ini dipakai eksklusif oleh Kanselir seorang diri secara lokal (single-user, tanpa login/register/role), atau ada orang lain (tim/kolaborator) yang ikut mengakses sehingga perlu sistem login dan pembagian hak akses?
- **Recommended**: Single-user lokal eksklusif untuk Kanselir tanpa login/autentikasi (full akses CRUD task, repo, dan folder mapping).
- **User Answer**: "Gua sendiri dan gabakal gua publish"
- **Agreed Argument**: Aplikasi hanya digunakan oleh Kanselir seorang diri secara lokal dengan akses penuh tanpa autentikasi, dan tidak akan dipublish ke publik. (`K-02` RESOLVED.)

### `D-004`: Mekanisme Hybrid Baca & Kelola Task (`K-03`)
- **Question**: Ketika app "baca task berdasarkan repository", mekanisme mana yang dimaksud: (A) CRUD di app + verifikasi folder, (B) Scan file di repo saja, atau (C) Hybrid (CRUD di app + auto-scan existing di repo)?
- **Recommended**: Opsi (C) Hybrid — task dari UI app disimpan terstruktur dan app juga memindai folder default / path coding yang sudah ada di repo agar langsung terbaca di Board.
- **User Answer**: "C"
- **Agreed Argument**: Aplikasi bekerja secara Hybrid: mendukung penambahan/pengelolaan task langsung dari UI sekaligus auto-scan task/folder existing di repository ke Board. (`K-03` masih `OPEN` — memunculkan sub-cabang: apa yang di-scan otomatis, daftar lengkap folder default tanpa "dll", mekanisme coding path vs non-coding, multi-repo, dan fitur Board.)

### `D-005`: Sumber Data Auto-Scan & Storage SQLite (`K-03`, `K-05`, `K-09`)
- **Question**: Saat fitur auto-scan memindai folder-folder di repository, apa persisnya yang dimunculkan sebagai kartu Task di Board: (A) Hanya checklist Markdown, (B) Checklist Markdown + task dari UI sebagai Task sementara file folder kategori lain sebagai Explorer/konteks, atau (C) Setiap file jadi Task?
- **Recommended**: Opsi (B) — Task di Board dari UI app + checklist Markdown `- [ ]`/`- [x]`, isi folder lain sebagai Explorer/konteks yang bisa ditautkan ke task.
- **User Answer**: "B. Task Item Dibuat di Sql.lite"
- **Agreed Argument**: Task item disimpan di SQLite (task dari UI + hasil scan checklist Markdown `.md`), sementara isi folder kategori lainnya diindeks sebagai Explorer/konteks folder yang dapat ditautkan ke task. (`K-03` masih `OPEN`; memunculkan sub-cabang: sinkronisasi 1-arah vs 2-arah antara SQLite dan file `.md`, daftar lengkap folder default tanpa "dll", mekanisme coding path vs non-coding, multi-repo, dan struktur Board.)

### `D-006`: Daftar Final Kategori Folder Default (`K-03`)
- **Question**: Apakah kita kunci persis 5 kategori bawaan (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) dengan alias otomatis + 1 slot `Custom` sebagai daftar final tanpa "dll"?
- **Recommended**: Kunci 5 kategori bawaan dengan alias otomatis + 1 slot `Custom`.
- **User Answer**: "oke gas, tapi di 5 itu .agents ya"
- **Agreed Argument**: Daftar final kategori folder default terdiri dari 5 kategori bawaan: (1) `Assets` (`assets`, `public/assets`, `media`, `static`), (2) `Workflows` (`workflows`, `workflow`, `.github/workflows`, `docs/workflows`), (3) `Documentation` (`docs`, `documentation`, `doc`, `notes`), (4) `Code Repo` (`src`, `app`, `code`, `packages`, `apps`), (5) `.agents` (utama `.agents`, alias `agents`, `.claude`, `.gemini`), ditambah (6) `Custom` (manual mapping per repo). (`K-03` masih `OPEN`.)

### `D-007`: Path Task Coding vs Folder Task Non-Coding (`K-03`)
- **Question**: Apakah path untuk Task Coding boleh menunjuk ke path absolut di luar root repository proyek utama sekaligus path relatif di dalam repo, sementara Non-Coding otomatis membaca folder kategori di root repository aktif?
- **Recommended**: Izinkan path relatif maupun absolut (termasuk external code repo) untuk Task Coding, dan auto-read folder kategori di root repo aktif untuk Non-Coding.
- **User Answer**: "setuju"
- **Agreed Argument**: Task Coding mendukung path relatif di dalam repo maupun path absolut di luar root repo utama; Task Non-Coding membaca folder kategori default/custom di dalam root repository aktif. (`K-03` masih `OPEN`.)

### `D-008`: Multi-Repository di MVP v1 (`K-03`, `K-10`)
- **Question**: Apakah kemampuan mengelola banyak repository (1..N repo, switch per-repo + view "All Repositories") dimasukkan langsung di MVP v1 atau ditunda?
- **Recommended**: Masukkan langsung di MVP v1.
- **User Answer**: "Masuk MVP"
- **Agreed Argument**: Multi-Repository (1..N repo lokal dengan sidebar switcher dan view All Repositories) masuk dalam cakupan MVP v1. (`K-03` masih `OPEN`.)

### `D-009`: Struktur 3 Kolom Board (`K-03`, `K-05`)
- **Question**: Kolom status apa saja di Board: (A) 2 kolom (`Todo`, `Done`), (B) 3 kolom (`Todo`, `In Progress`, `Done`), atau (C) 4 kolom (`Backlog`, `Todo`, `In Progress`, `Done`)?
- **Recommended**: Opsi (B) 3 kolom (`Todo`, `In Progress`, `Done`).
- **User Answer**: "B"
- **Agreed Argument**: Board menggunakan 3 kolom status baku: `Todo`, `In Progress`, dan `Done`. (`K-03` masih `OPEN`.)

### `D-010`: Read-Only Filesystem & Single Source of Truth di SQLite (`K-03`, `K-05`, `K-06`)
- **Question**: Bagaimana interaksi app terhadap filesystem repository: (A) 100% Read-Only (scan 1-arah ke SQLite), (B) Read-Only `.md` + tombol opsional buat folder default, atau (C) 2-arah penuh?
- **Recommended**: Opsi (B) — read-only untuk `.md` + tombol opsional buat folder default.
- **User Answer**: "Dari SqLite aja, pada SQL Lite simpen tasknya repositorynya dll"
- **Agreed Argument**: Aplikasi bersifat 100% Read-Only terhadap filesystem repository (scan 1-arah ke SQLite); seluruh data task, repository, dan konfigurasi disimpan di SQLite. (`K-03` RESOLVED; kata "dll" dicatat untuk digali tuntas di `K-05 Data & Entities`.)

### `D-011`: Add Repository & Identifier Relasi Repository pada Task (`K-04`, `K-05`)
- **Question**: Bagaimana pemindaian folder & `.md` dipicu (auto-scan awal + Rescan manual vs real-time watcher)?
- **Recommended**: Opsi (A) — auto-scan saat daftar repo + tombol manual Rescan/Refresh.
- **User Answer**: "Saat add repository, pathnya disimpan ke sqlite. jadi task task tadi akan dikasih identifier dari Repository apa"
- **Agreed Argument**: Saat Add Repository, path repository disimpan ke SQLite dan setiap task terikat pada identifier repository asalnya (`repository_id`).

### `D-012`: Trigger Scan Ulang Manual ("Rescan / Refresh") (`K-04`, `K-09`)
- **Question**: Setelah repository terdaftar dan di-scan pertama kali, bagaimana pemindaian ulang dipicu: (A) Manual lewat tombol Rescan/Refresh, atau (B) Real-time background file watcher?
- **Recommended**: Opsi (A) — auto-scan sekali saat Add Repository + tombol manual Rescan/Refresh.
- **User Answer**: "A"
- **Agreed Argument**: Alur utama terkunci: (1) Add Repository (simpan `root_path` ke SQLite + auto-scan awal), (2) Create/Manage Task Coding (path relatif/absolut) & Non-Coding (folder kategori repo), (3) Cek & pindahkan status di Board (`Todo` ↔ `In Progress` ↔ `Done`) + Rescan manual via tombol Refresh. (`K-04` RESOLVED.)

### `D-013`: Skema 4 Entitas SQLite & NanoID (`K-05`)
- **Question**: Apakah persis 4 entitas (`repositories`, `folder_mappings`, `tasks`, `repo_files_cache`) dengan field wajib/opsional tersebut sudah pas, atau ada yang perlu ditambah/dibuang?
- **Recommended**: Kunci persis 4 entitas tersebut dengan input wajib minimal (`repository`, `title`, `task_type`, `target_path`/`category`).
- **User Answer**: "Oke gas, idnya pake NanoId"
- **Agreed Argument**: 4 entitas SQLite (`repositories`, `folder_mappings`, `tasks`, `repo_files_cache`) dikunci final dengan semua `id` menggunakan NanoID.

### `D-014`: Kebijakan Hard Delete & Retensi Permanen Task Done (`K-05`)
- **Question**: Kebijakan hapus data: (A) Hard Delete langsung dengan konfirmasi dialog + task `Done` disimpan permanen, atau (B) Soft Delete / Archive?
- **Recommended**: Opsi (A) Hard Delete dengan konfirmasi dialog + task `Done` permanen tanpa auto-purge.
- **User Answer**: "A"
- **Agreed Argument**: Hapus task/repository dilakukan secara Hard Delete di SQLite dengan dialog konfirmasi (cascade untuk data milik repo di SQLite, tidak menyentuh filesystem); task `Done` disimpan permanen sampai dihapus manual. (`K-05` RESOLVED.)

### `D-015`: Persist Baca `.md` Task + SQLite Source of Truth & Aturan Rescan (`K-06`)
- **Question**: Consistency Guard untuk `D-004`/`D-005` — apakah mempertahankan auto-import checklist `.md` 1-arah (SQLite menang saat Rescan) atau membuang parser `.md`?
- **Recommended**: Option B — Change Spec (buang parser `.md`), atau Option A — Persist jika memang memanfaatkan file `.md` dari skill.
- **User Answer**: "Oww kalo gitu dari Skill ya, saya tetep mau dia baca md file tasknya, tapi untuk di boardnya tetep baca sql lite, flownya saat task udah kelar dan gada revisi, dia akan update sql lite agar tasknya jadi complete, yang dibaca sistem tetep sqlitenhya"
- **Agreed Argument**: `D-004` & `D-005` tetap berlaku (Persist). App membaca/mengimpor task dari file `.md` (seperti output skill `04-tasks.md`), Board selalu membaca dari SQLite, Rescan tidak menimpa status existing di SQLite (SQLite menang), dan update status menjadi `Done` dilakukan di SQLite ketika task sudah selesai tanpa revisi. (`K-06` masih `OPEN` untuk batas angka scan & aturan validasi; memunculkan cabang `K-08` terkait apakah skill/CLI juga bisa memanggil API/update SQLite.)

### `D-016`: Validasi Path Strict, Batas Angka Scan & Transisi Status (`K-06`)
- **Question**: Apakah 4 aturan validasi & batas angka (root_path unik, title 1–200 + coding target_path warning jika belum eksis, transisi bebas 3 kolom, batas scan depth 6 / 1 MB / 5.000 file) sudah pas?
- **Recommended**: Kunci 4 aturan tersebut dengan warning badge untuk path belum eksis.
- **User Answer**: "1. Oke Setuju Tapi kalo gitu kita Harus Buat 1 Layer diatas Task, Jadi Task Udah berupa poin poin pekerjaan, namanya Milestone. Berarti Project=repository-> Milestone= Featurenya -> Task => tugas yang udah kecil kecil. 2. Setuju, Tapi Harusnya gada si path yang gavalid, karna tar ini akan berkorelasi dengan agents. 3. Yes. 4. Yes. Oh iya Kayanya Auto Scan aja Cukup gausa didepan, karena kan dia lazy scan juga, contoh di workspace ada project a-c saat klik project a, baru repositorynya di load/scan"
- **Agreed Argument**: Validasi ketat dikunci: `root_path` wajib valid/eksis/unik, `target_path` Task Coding **wajib valid & eksis di disk** (strict karena berkorelasi dengan agents), transisi status bebas antar 3 kolom, dan batas scan (`depth 6`, `.md <= 1 MB`, max `5.000` cache file, ignore list) disetujui. *(Consistency Guard dipicu untuk 2 perubahan terhadap keputusan lama: `D-013` penambahan layer `Milestone` dan `D-012` perubahan ke Lazy Auto-Scan saat klik project.)*

### `D-017`: Change Spec `D-013` — Tambah Layer `Milestone` (Hierarki 3-Level) (`K-05`)
- **Question**: Consistency Guard untuk `D-013`: Persist 4 entitas (`Repository → Task`) atau Change Spec tambah entitas ke-5 `milestones` (`Repository → Milestone → Task`)?
- **Recommended**: Option B — Change Spec (tambah entitas `milestones` dengan ID NanoID).
- **User Answer**: "B"
- **Agreed Argument**: `D-013` ditandai `SUPERSEDED` dan digantikan oleh `D-017`: SQLite memiliki 5 entitas (`repositories`, `milestones`, `folder_mappings`, `tasks`, `repo_files_cache`), semua ID menggunakan NanoID, dengan hierarki `Repository (Project) → Milestone (Feature) → Task (poin pekerjaan kecil)`.

### `D-018`: Aturan `milestone_id` Wajib, Auto-Mapping `.md` & Progres Otomatis (`K-05`, `K-06`)
- **Question**: Bagaimana aturan relasi `Milestone` → `Task` dan progres Milestone: (A) `milestone_id` wajib dengan auto-mapping dari nama folder/file `.md` + fallback `"General"` + progres otomatis `Done / Total`, atau (B) `milestone_id` opsional & status manual?
- **Recommended**: Opsi (A).
- **User Answer**: "A"
- **Agreed Argument**: Setiap Task wajib memiliki `milestone_id`; scan `.md` otomatis memetakan/membuat Milestone dari nama folder/file `.md`, task manual fallback ke Milestone `"General"`, dan progres/status Milestone dihitung otomatis dari rasio `Done / Total`. (`K-05` RESOLVED.)

### `D-019`: Change Spec `D-012` — Lazy Auto-Scan Saat Klik Project (`K-04`, `K-09`)
- **Question**: Consistency Guard untuk `D-012`: Persist scan saat Add Repository atau Change Spec menjadi Lazy Auto-Scan saat klik project/repository di sidebar (plus tombol Refresh manual saat sedang terbuka)?
- **Recommended**: Option B — Change Spec (Lazy Auto-Scan saat klik project + tombol Refresh manual).
- **User Answer**: "B"
- **Agreed Argument**: `D-012` ditandai `SUPERSEDED` dan digantikan oleh `D-019`: Add Repository hanya menyimpan metadata & `root_path` ke SQLite, sedangkan auto-scan dijalankan secara lazy saat repository tersebut diklik/dibuka (ditambah tombol Refresh manual jika ingin rescan saat sedang terbuka). (`K-04` dan `K-06` RESOLVED.)

### `D-020`: Perilaku Fail-Safe Edge Cases & Failure Modes (`K-07`)
- **Question**: Apakah 5 perilaku penanganan error/edge cases (repo path hilang, coding target_path hilang, `.md` corrupt/skip parsial, checklist dihapus di `.md` → badge `"Source removed"`, dan scan lock per repo) sudah pas dikunci?
- **Recommended**: Kunci seluruh 5 perilaku fail-safe tersebut tanpa auto-delete data SQLite.
- **User Answer**: "kunci"
- **Agreed Argument**: Seluruh 5 skenario edge case dikunci fail-safe: tidak ada auto-delete data SQLite akibat perubahan disk, partial success untuk file `.md` bermasalah, dan concurrency lock per `repository_id`. (`K-07` RESOLVED.)

### `D-021`: Integrasi Lokal Murni — Filesystem Read-Only & Local REST API (`K-08`)
- **Question**: Integrasi apa saja di MVP v1: (A) Local Filesystem read-only + Local HTTP REST API (`127.0.0.1`) untuk UI & AI Agent/Skill tanpa cloud/Git CLI, (B) Opsi A + Git CLI read-only, atau (C) Tanpa API untuk Agent/Skill?
- **Recommended**: Opsi (A).
- **User Answer**: "A"
- **Agreed Argument**: Tidak ada layanan eksternal/cloud maupun credential; integrasi MVP v1 hanya Local Filesystem (read-only) dan Local HTTP REST API pada `127.0.0.1` untuk UI dan AI Agent/Skill lokal. (`K-08` RESOLVED.)

### `D-022`: Platform & Tech Stack — Electron Desktop App (`K-09`)
- **Question**: Pilih platform & stack final: (A) Local Web App, (C-1) Electron Desktop App, atau (C-2) Tauri Desktop App?
- **Recommended**: Opsi (C-1) Electron Desktop App (React + Vite + TS + Node/SQLite + `nanoid` + Local REST API).
- **User Answer**: "c-1"
- **Agreed Argument**: Aplikasi dibangun sebagai Electron Desktop App berbasis React + Vite + TypeScript + `better-sqlite3` + `nanoid` + Local HTTP REST API di Main Process.

### `D-023`: Target Performa, Keamanan Lokal, Budget & Deadline (`K-09`)
- **Question**: Apakah target performa (startup ≤ 3s, lazy-scan ≤ 2s, update Board < 100ms), keamanan lokal (`127.0.0.1`, `contextIsolation: true`, `nodeIntegration: false`, read-only repo), budget `$0`, dan deadline fleksibel disetujui?
- **Recommended**: Kunci seluruh batas NFR, keamanan lokal, budget `$0`, dan deadline fleksibel tersebut.
- **User Answer**: "okay acc"
- **Agreed Argument**: Seluruh target performa, postur keamanan Electron/localhost, budget `$0`, dan deadline fleksibel dikunci untuk MVP v1. (`K-09` RESOLVED.)

### `D-024`: Scope MVP v1 (Termasuk Embedded Terminal, Git Review/Commit, 2 Tipe Milestone & Duplikasi Skill) (`K-09`, `K-10`)
- **Question**: Apakah Embedded Terminal ditunda ke Fase 2 (Opsi A) atau masuk MVP v1 (Opsi B), dan apakah pembagian In-Scope/Deferred/Non-Goals sudah pas?
- **Recommended**: Opsi (A) tunda Embedded Terminal ke Fase 2.
- **User Answer**: "Yang kamu kasih saya sudah setuju, tapi Embeded terminal itu harus masuk ke mvp. Karena saya pake terminalnya bukan dengan flow saya buka sendiri lalu ketik terminalnya, tapi didalamnya saat misalnya milestone selesai, dia munculin di milestonenya Git diff per task(seperti Merge request), lalu saat udah cocok/sesuai baru bisa di commit, untuk commit kita bisa pilih commit per task atau commit per milestone, baru user isi messagenya. lalu kita kan punya beberapa flow pake skill wf, nah kalo misalnya data datanya belom ada filenya saat di milestone, kita punya tombol discover, itu akan spawn cli gemini di directory itu untuk wf-discover. makanya milestone gaselalu berisi tugas panjang yang butuh workflow, bisa juga tugas pendek untuk fixing something doang. kalo yang pake workflow, nanti diakhir dia akan tutup cli dan kembaliin ke aplikasi saat tahapan workflownya selesai. untuk skill workflow sekarang jangan di ubah, duplicate skillnya kalo mau diubah ubah"
- **Agreed Argument**: Embedded Terminal (`xterm.js` + `node-pty`), Git diff review & selective commit (per task / per milestone), 2 tipe Milestone (Workflow vs Quick/Fix), dan tombol spawn CLI workflow masuk MVP v1; skill workflow existing dilarang diubah (wajib duplicate jika perlu modifikasi).

### `D-025`: Change Spec `D-010` & `D-021` — Tambah Git CLI Lokal & Embedded PTY Terminal (`K-03`, `K-08`, `K-10`)
- **Question**: Consistency Guard untuk `D-010` & `D-021`: Persist read-only tanpa Git CLI, atau Change Spec agar scan tetap read-only tetapi menambah integrasi Git CLI lokal (`status`/`diff`/`add`/`commit` eksplisit) dan Embedded PTY Terminal untuk spawn AI CLI lokal?
- **Recommended**: Option B — Change Spec.
- **User Answer**: "B"
- **Agreed Argument**: `D-010` dan `D-021` ditandai `SUPERSEDED` dan digantikan `D-025`. Scan `.md`/folder tetap read-only, sementara Git CLI lokal (`/usr/bin/git`) dan Embedded PTY Terminal (`node-pty` + `xterm.js`) masuk integrasi resmi MVP v1.

### `D-026`: Default CLI `agy` (Configurable) & Callback Auto-Close Embedded Terminal (`K-08`)
- **Question**: Binary CLI mana yang jadi default dan bagaimana auto-close terminal: (A) Default `agy` (configurable di Settings) + callback HTTP lokal dari duplikat skill untuk auto-close & rescan, atau (B) Default `gemini` + tunggu exit code 0?
- **Recommended**: Opsi (A).
- **User Answer**: "A"
- **Agreed Argument**: Panel Embedded Terminal menyatu di window Electron, default menggunakan `agy` (configurable di Settings), dan auto-close kembali ke halaman Milestone + Lazy-Rescan dipicu oleh callback HTTP lokal `/api/workflow-sessions/:id/complete` dari duplikat skill workflow (dengan fallback tombol manual `"Close & Rescan"`). (`K-08` RESOLVED.)

### `D-027`: Configurable Workflow Stages di SQLite (`K-05`, `K-10`)
- **Question**: Tombol stage workflow apa saja yang tampil di Workflow Milestone: (A) Full 8-stage duplikat atau (B) Core 5-stage?
- **Recommended**: Opsi (A) Full 8-stage duplikat.
- **User Answer**: "Workflownya configurable, jadi bisa diubah sesuai kebutuhan user"
- **Agreed Argument**: Tahapan workflow dibuat configurable melalui tabel `workflow_stages` di SQLite (ID NanoID) dengan preset bawaan 8 stage duplikat `wf-pipeline`; Kanselir bebas menambah, mengedit, mengurutkan, atau menonaktifkan stage, command skill, dan file artefak yang dicek.

### `D-028`: Auto-Match Git Diff Per Task + Task Index & Selective Commit (`K-06`, `K-10`)
- **Question**: Cara pemetaan Git diff per task & selective commit: (A) Auto-match via `target_path` + grup `"Unassigned Changes"` + checkbox commit per task/milestone, atau (B) Flat list manual?
- **Recommended**: Opsi (A).
- **User Answer**: "A, sekalian nanti task index mana aja yang dia ubah"
- **Agreed Argument**: Git diff review mengelompokkan perubahan otomatis via `target_path` Task + grup `"Unassigned Changes"`, menampilkan task index serta daftar file yang diubah per task, dan mendukung selective commit per Task atau per Milestone dengan input commit message dari Kanselir. (`K-10` RESOLVED.)

### `D-029`: Kriteria Sukses Terukur & Kill Criterion (`K-11`)
- **Question**: Setelah 2 minggu pemakaian, ukuran terukur apa yang menandakan sukses dan apa kill criterion-nya?
- **Recommended**: Sukses jika 100% proyek lokal aktif terdaftar (< 10s cek Board), ≥ 1 Milestone penuh end-to-end sampai commit, nol lupa task/path salah; Kill criterion jika masih sering kembali ke terminal/file luar karena lambat (> 3s) atau menambah friksi.
- **User Answer**: "setuju"
- **Agreed Argument**: Kriteria sukses terukur dan kill criterion evaluasi 2 minggu dikunci sesuai rekomendasi. (`K-11` RESOLVED.)

### `D-030`: Packaging Linux AppImage, Lokasi SQLite Persisten & Panduan Porting Windows untuk Agents (`K-12`)
- **Question**: Skema rilis & operasional: (A) `npm run dev` + build lokal Linux AppImage + SQLite di `~/.config/repo-task-manager/data.db`, atau (B) `npm run dev` saja?
- **Recommended**: Opsi (A).
- **User Answer**: "A. tambahan: karena saya rencananya mau pake ini juga di Windows saya,saat development selesai, saya pengen ada panduan md files untuk agents agar bisa transform ke windows yaa"
- **Agreed Argument**: Rilis lokal Linux menggunakan `npm run dev` + build Linux AppImage (plus `.desktop` shortcut opsional) dengan SQLite persisten di Electron userData (`~/.config/repo-task-manager/data.db`), ditambah deliverable wajib berupa panduan Markdown untuk AI Agents (`docs/WINDOWS_PORTING_GUIDE.md`) guna mem-port aplikasi ke Windows setelah development selesai. (`K-12` RESOLVED.)

### `D-031`: Change Spec `D-027` — Workflow Stages Global + Per-Milestone Override (`K-05`, `K-10`)
- **Question**: Consistency Guard untuk `D-027`: Persist global-only `workflow_stages` atau Change Spec menjadi Global default + Per-Milestone Override?
- **Recommended**: Option B — Change Spec (preset Global di `workflow_stages` + clone/override per Milestone di `milestone_workflow_stages` + `"Reset to Global"`).
- **User Answer**: "1. B"
- **Agreed Argument**: `D-027` ditandai `SUPERSEDED` dan digantikan `D-031`: setiap Milestone default memakai Global `workflow_stages`, dapat klik `"Override for Milestone"` untuk meng-clone dan mengedit stage sendiri di `milestone_workflow_stages`, serta dapat `"Reset to Global"` kapan saja.

### `D-032`: Change Spec `D-006` — Foldering 3 Kategori (`WorkSpace`, `docs`, `Custom`) + Native Folder Picker Override (`K-03`, `K-10`)
- **Question**: Consistency Guard untuk `D-006`: Persist 5+1 kategori atau Change Spec menjadi 3 kategori (`WorkSpace`, `docs`, `Custom`) dengan native folder picker yang langsung terbuka dari `root_path` repo?
- **Recommended**: Option B — Change Spec (3 kategori + Browse native folder picker di `Configure Mappings` mulai dari `root_path` repository).
- **User Answer**: "1. B / 2. a. dan atur pilih sendiri aja"
- **Agreed Argument**: `D-006` ditandai `SUPERSEDED` dan digantikan `D-032`: kategori foldering diringkas menjadi `WorkSpace`, `docs`, dan `Custom`; semua path dapat di-override bebas (relatif, root `.`, atau path absolut) memakai native folder picker yang langsung membuka `root_path` repo aktif.

## Decision Change Log

| Date | Affected ID | Action | Previous | Updated | Reason |
|---|---|---|---|---|---|
| 2026-12-21 | `D-013` | `SUPERSEDED` → `D-017` | 4 entitas SQLite (`Repository → Task`) | 5 entitas SQLite (`Repository → Milestone → Task`) semua NanoID | Kanselir memilih Option B (Change Spec) agar task kecil terkelompok di bawah fitur (`Milestone`) |
| 2026-12-21 | `D-012` | `SUPERSEDED` → `D-019` | Auto-scan saat Add Repository + tombol Rescan manual | Lazy Auto-Scan saat klik/buka project di sidebar + tombol Refresh manual | Kanselir memilih Option B (Change Spec) agar multi-project di workspace tetap ringan dan hanya di-scan saat dibuka |
| 2026-12-21 | `D-010` | `SUPERSEDED` → `D-025` | Interaksi filesystem 100% read-only tanpa modifikasi apa pun | Scan folder/file `.md` tetap read-only, tetapi mengizinkan `git add`/`git commit` eksplisit & spawn AI CLI lokal via Embedded PTY Terminal | Kanselir memilih Option B (Change Spec) untuk mendukung Git commit per task/milestone & workflow CLI di MVP v1 |
| 2026-12-21 | `D-021` | `SUPERSEDED` → `D-025` | Tanpa integrasi Git CLI; hanya Local Filesystem + Local REST API | Tambah integrasi Git CLI lokal (`/usr/bin/git`) dan Embedded PTY Terminal (`node-pty` + `xterm.js`) | Kanselir memilih Option B (Change Spec) untuk fitur MR-style Git diff/commit & spawn workflow CLI di MVP v1 |
| 2026-12-22 | `D-027` | `SUPERSEDED` → `D-031` | Satu tabel konfigurasi global `workflow_stages` untuk semua Milestone | Preset Global `workflow_stages` + optional override per Milestone (`milestone_workflow_stages`) + `"Reset to Global"` | Kanselir memilih Option B (Change Spec) agar tiap Milestone dapat meng-override workflow stage sementara default tetap Global |
| 2026-12-22 | `D-006` | `SUPERSEDED` → `D-032` | 5 kategori default (`Assets`, `Workflows`, `Documentation`, `Code Repo`, `.agents`) + `Custom` | 3 kategori (`WorkSpace`, `docs`, `Custom`), semuanya dapat di-override via native folder picker mulai dari `root_path` repo | Kanselir memilih Option B (Change Spec) agar foldering lebih ringkas dan bisa langsung browse/override dari root repository |
