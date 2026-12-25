# Executive RP Medical Center — SAHD

Website profil medical service dan fire department untuk komunitas GTA Roleplay Executive RP di Los Santos dan Sandy Shores. Konten website menggunakan bahasa Inggris, dengan halaman khusus kolaborasi Pendulus X SAHD.

## Tech stack

| Teknologi | Penggunaan |
| --- | --- |
| Next.js 16 (App Router) | Routing, rendering, dan production build |
| React 19 | Komponen dan interaksi antarmuka |
| TypeScript 5 | Pemeriksaan tipe |
| Tailwind CSS 4 dan shadcn UI | Antarmuka portal, form, dialog, serta menu |
| CSS | Styling website publik |
| Supabase | Integrasi auth, database PostgreSQL, dan avatar storage |
| Recharts | Analytics surgery |
| Framer Motion 12 | Animasi antarmuka |
| Lucide React | Ikon |
| Google Fonts — DM Sans | Tipografi |
| Node.js dan npm | Runtime pengembangan dan pengelolaan dependensi |

Versi dependensi yang terpasang dikunci dalam `package-lock.json`.

## Menjalankan secara lokal

Gunakan Node.js >= 22.13.0 (disarankan versi LTS yang masih didukung) dan npm.

```sh
npm ci
cp .env.example .env.local  # jika .env.local belum ada
npm run dev -- --port 8766
```

Buka [portal lokal](http://127.0.0.1:8766/login).

```sh
# Memeriksa production build dan tipe TypeScript
npm run build

# Menjalankan hasil production build
npm start
```

Website publik dapat berjalan tanpa konfigurasi database. Portal staf memakai login Discord dan menyediakan mode demo khusus development lokal. Jalankan `npm test` untuk memeriksa aplikasi.

## Environment variables

Gunakan `.env.local` untuk development dan **Vercel → Project Settings → Environment Variables → Production** untuk produksi. URL dan ID di bawah ini khusus proyek SAHD. Nilai dalam `<...>` harus diisi dari layanan terkait. Jangan commit file yang berisi secret.

| Variabel | Development lokal | Vercel Production |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ghillblstwkbkxuoqqkw.supabase.co` | `https://hfcpsevrffbzqskfwnno.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `<publishable key Supabase development>` | `<publishable key Supabase production>` |
| `DATABASE_URL` | `<connection string Transaction pooler Supabase development>` | `<connection string Transaction pooler Supabase production>` |
| `SAHD_APP_URL` | `http://127.0.0.1:8766` | `https://dashboard-sahd.vercel.app` |
| `GEMINI_API_KEY` | `<Gemini API key untuk development>` | `<Gemini API key untuk production>` |
| `GEMINI_TEXT_MODEL` | `gemini-3.5-flash-lite` | `gemini-3.5-flash-lite` |
| `SUPABASE_SERVICE_ROLE_KEY` | `<service_role key Supabase development>` | `<service_role key Supabase production>` |
| `CRON_SECRET` | Opsional; kosong jika cron tidak diuji | `<secret acak khusus cron>` |
| `DISCORD_GUILD_ID` | `1329133647852343356` | `1329133647852343356` |
| `DISCORD_PATIENT_ROLE_ID` | `1338835105841676322` | `1338835105841676322` |
| `DISCORD_VERIFICATION_SECRET` | `<secret acak minimal 32 karakter>` wajib untuk login Discord | `<secret acak minimal 32 karakter>` wajib untuk login Discord |
| `VAPID_PUBLIC_KEY` | `<public key dari pasangan VAPID development>` | `<public key dari pasangan VAPID production>` |
| `VAPID_PRIVATE_KEY` | `<private key pasangannya>` | `<private key pasangannya>` |
| `VAPID_SUBJECT` | `https://dashboard-sahd.vercel.app` | `https://dashboard-sahd.vercel.app` |

- **Supabase:** Salin publishable key dan legacy `service_role` dari **Project Settings → API Keys**, dari proyek yang sesuai. `service_role` hanya untuk server dan digunakan antara lain untuk push serta pembersihan lampiran.
- **Database (Drizzle):** `DATABASE_URL` wajib untuk portal staf. Salin dari **Supabase → Connect → Transaction pooler** (port `6543`) dan isi password database. Koneksi ini dapat melewati RLS, jadi hanya untuk server dan jangan pernah memakai awalan `NEXT_PUBLIC_`. Tempatkan region Vercel Functions sama dengan region Supabase karena setiap transaksi memerlukan beberapa perjalanan ke database.
- **Gemini:** Ambil key dari Google AI Studio. Tanpa key, Case Assistant tidak dapat menghasilkan atau menerjemahkan hasil.
- **Cron dan verifikasi Discord:** Buat masing-masing secret terpisah dengan `openssl rand -hex 32`. Cron menggunakan `CRON_SECRET` untuk endpoint pembersihan lampiran.
- **Push Announcement:** Buat pasangan VAPID sekali dengan `npx web-push generate-vapid-keys` jika belum ada. Untuk production yang sudah berjalan, gunakan pasangan yang sudah disimpan agar langganan push lama tetap berlaku.
- **Discord OAuth:** Client ID dan Client Secret diisi pada provider **Discord di Supabase**, bukan di `.env.local` atau Vercel. Tambahkan callback frontend yang sesuai di Redirect URLs Supabase: `http://127.0.0.1:8766/auth/callback`, `https://dashboard-sahd.vercel.app/auth/callback`, dan `https://dashboard-sahd.clarishna.my.id/auth/callback` pada proyek masing-masing.
- `NODE_ENV`, `VERCEL`, dan `VERCEL_ENV` ditetapkan oleh Next.js atau Vercel. Setelah mengubah konfigurasi, restart server lokal atau redeploy di Vercel.

## Halaman dan fitur

- `/` — Beranda, fasilitas, layanan, spesialisasi medis, dan peta lokasi.
- `/medical-service` — Struktur organisasi medis dan manajemen, layanan, serta seragam.
- `/fire-department` — Struktur organisasi, layanan penyelamatan, seragam, dan armada.
- `/pendulus-x-sahd` — Profil kolaborasi balap, anggota tim, driver, dan team principal.
- Gallery di footer setiap halaman — 35 foto, thumbnail ringan, navigasi sebelumnya/berikutnya, tombol panah keyboard, serta Escape untuk menutup.
- Navigasi responsif, tema setiap divisi, dan peta yang dapat diperbesar.

## Upload template report

Gunakan file PDF berbasis teks, DOCX, atau TXT pada dialog **Upload Template**. PDF dan DOCX maksimal 4 MB; TXT maksimal 64 KB. PDF dibatasi 50 halaman, dan hasil ekstraksi dibatasi 64.000 karakter. Isi file dibaca di browser sebagai teks: placeholder seperti `{{Title}}` tetap bisa dipakai, tetapi gambar, gaya dokumen, dan PDF hasil scan tidak diimpor.

## 3D Anatomy

Menu **3D Anatomy** di `/anatomy` tersedia untuk semua anggota portal. Viewer [Human Atlas](https://github.com/ashemag/human-atlas) disertakan sebagai build statis di `public/human-atlas/`, bersumber dari commit `1c38bf35c254a891200d3cedecfd57abebe83d8d`. Model dimuat saat halaman atlas dibuka. Pilihan Female menggunakan model pembelajaran eksperimental dari [Anatolume](https://github.com/isunky/Anatolume), commit c4a9b04a40b0a77f56b534631f25931d98e15823, dengan atribusi BodyParts3D dan HRA di viewer.

Panel **Browse** memakai wilayah tubuh dan area belajar dari [Human Atlas Enhanced](https://github.com/PrejudiceNeutrino/human-atlas-enhanced), commit `fb3ca0f3950dafce4d262c3a0404959753796791`. Hanya ID struktur yang tersedia di masing-masing model yang ditampilkan. Viewer juga mengadaptasi pemutaran Explode bertahap dari repositori yang sama, serta menyediakan Random Anatomy, pengaturan tampilan, dan pemulihan struktur tersembunyi satu per satu. Untuk membangun ulang metadata, jalankan `python3 scripts/build-anatomy-discovery.py /path/to/human-atlas-enhanced/public public/human-atlas/models`.

Tab **Learn** menyediakan materi Bahasa Indonesia dan Inggris mengikuti pengaturan bahasa portal, diadaptasi dari commit Enhanced yang sama, untuk sistem pencernaan, pernapasan, dan limfoid. Bangun ulang data dengan `python3 scripts/build-anatomy-learning.py /path/to/human-atlas-enhanced public/human-atlas/learn`.

Di dalam **Learn**, **Visualize** menyediakan model 3D yang bisa diputar, digeser, diperbesar, dan diklik untuk inspeksi. Panel Visibility dan Inspect mengapit kanvas di desktop. Pemutaran Explode pada Explore berhenti di 30%. **Gallery** memuat 94 gambar dengan pencarian, filter kategori, favorit, dan dialog Inspect Figure. Latihan label tersedia untuk gambar sistem pencernaan yang memiliki label terverifikasi. **Study Tools** tersedia di dalam Learn.

Untuk memperbarui build, terapkan `scripts/patches/human-atlas-portal.patch` pada source Human Atlas dan jalankan `npm run build -- --base=/human-atlas/`. Salin HTML dan aset hasil build; pertahankan manifest, model, dan atribusi yang sudah tersedia di `public/human-atlas/`. URL chunk di kedua manifest menggunakan awalan `/human-atlas/models/`. Lisensi kode MIT dan atribusi BodyParts3D 4.0 (CC BY 4.0) tersedia di viewer. Atlas ditujukan untuk pembelajaran.

## Update portal — 16 November 2026

- **Tampilan** — Sidebar dan navbar floating dengan blur, navigasi Explore/Learn memakai penanda aktif, serta tema light/dark tersambung ke viewer 3D.
- **Bahasa Learn** — Artikel dan aktivitas belajar tersedia sebagai data statis Indonesia dan Inggris. Terjemahan Indonesia dibuat dengan bantuan mesin dan belum melalui tinjauan ahli anatomi.

- **Dashboard** — Report Overview mengikuti keterlibatan pengguna. Tabel Cases dan Latest Appointments menampilkan semua data, dan pagination disembunyikan saat tabel kosong.
- **Laporan dan grafik** — Surgery dihitung dari Medical Team dan Operation, termasuk asisten. Big Fire di Report Overview mengikuti incident commander dan personel. Grafik Member Performance menyediakan filter dokter, tipe laporan, dan tanggal.
- **Form report** — Lebar search bar diseragamkan, Upload Template sejajar dengan filter, dan Attending Doctor dihapus dari Report Information pada Surgery.
- **Profil** — Navbar langsung memperbarui display name. Akun tanpa nomor badge menampilkan **No Badge Number**.
- **Akses** — Akses operasional dibuka untuk posisi dan divisi aktif. Grafik Member Performance khusus Director, Deputy Director, Advisor, Chief, dan Deputy. Penerapan migrasi Supabase `034_open_operational_access.sql` di production belum diverifikasi.

## Update portal — 19 Desember 2026

Rincian lengkap per file dan baris ada di [docs/UPDATE-2026-12-19.md](docs/UPDATE-2026-12-19.md).

- **Interaksi** — Skeleton memudar ke konten, menu muncul dari arah pemicunya, tab dan toggle memakai pill yang meluncur, toast dan alert baru dengan Motion.
- **Surgery** — Monitoring Before/After dengan TTV acak sesuai kasus, catatan kustom di Step 3, tombol Step 3 dua baris, consent tampil sebagai tile dengan preview dan dialog tambah, autofill dari consent, serta saran prompt radiology dari Gemini.
- **Editor** — Bullet dan numbered list tetap tampil di preview dan export.
- **Lampiran** — Hanya PNG, JPG/JPEG, WEBP, PDF, dan DOCX; isi file diperiksa di server. Migrasi `042_report_attachment_formats.sql` sudah dijalankan di development dan production sehingga PDF/DOCX diterima di Surgery.
- **Plastic** — New Player tercatat sebagai **FREE - New Citizens**.
- **Konsultasi** — Memilih chat tidak me-render ulang halaman, daftar chat berjarak dan ber-border, halaman tidak ikut scroll.
- **Settings** — Account Settings memakai container seperti Consultation Room.
- **3D Anatomy** — Human Atlas tampil penuh tanpa kartu terpisah, kontrol Learn memakai shadcn/animate-ui, dan tab Learn aktif kembali terbaca.
- **Environment** — `GEMINI_IMAGE_MODEL` tidak dipakai lagi.

## Struktur proyek

```text
server/                      Backend portal (MVC)
  controllers/               Memeriksa input dan menyusun respons API
  services/                  Aturan bisnis, tautan file, data awal portal
  models/                    Query Drizzle per fitur
  auth/member.ts             Satu-satunya pemeriksaan login anggota
  cache/shared.ts            Cache data yang sama untuk semua anggota
  db/                        Koneksi, skema, dan transaksi dengan RLS
  http/                      Pembungkus route, validasi, dan error
lib/use-records.ts           Cache daftar di browser (SWR)
app/
  layout.tsx                 Metadata, favicon, dan layout utama
  page.tsx                   Beranda
  globals.css                Styling dan layout responsif
  site-chrome.tsx             Navigasi dan footer bersama
  division-page.tsx           Tampilan divisi
  medical-data.ts            Data fasilitas dan spesialisasi
  medical-organization.tsx    Organisasi medis
  fire-organization.tsx       Organisasi pemadam
  location-map.tsx            Peta lokasi
  gallery.tsx                 Viewer galeri
  gallery-photos.json         Daftar foto galeri yang ditambahkan
  medical-service/            Halaman Medical Service
  fire-department/            Halaman Fire Department
  pendulus-x-sahd/             Halaman tim balap
public/
  gallery/                    Foto asli dan thumbnail galeri
  facilities/                 Foto referensi fasilitas
  outfits/                    Gambar seragam
  vehicles/                   Gambar armada
  racing/                     Foto dan portrait tim balap
```

File di `app/api/` hanya mengekspor controller. Query anggota selalu lewat `member.db(...)`, yang menjalankan transaksi sebagai role `authenticated` sehingga RLS tetap berlaku. Simpan di cache bersama hanya data yang sama untuk semua anggota aktif, lalu panggil `invalidate(tag)` setelah menulis. Migration tetap berupa SQL di `supabase/migrations/`; jika kolom berubah, sesuaikan `server/db/schema.ts`.

Untuk menambah foto, simpan foto dan thumbnail di `public/gallery/`, kemudian tambahkan `src` dan deskripsi `alt` pada `app/gallery-photos.json`. Thumbnail memakai nama file foto dengan akhiran `-thumb.webp`. Logo navbar dan favicon sama-sama memakai `public/sahd-logo.webp`.

Setelah menambah atau mengganti gambar di `public/`, jalankan `node scripts/optimize-images.mjs` (pratinjau tanpa mengubah file: `--dry`). Script mengubah gambar menjadi WebP lossy dengan ukuran sesuai tampilan; PNG/JPG diganti `.webp` dan daftar referensi yang perlu diperbarui dicetak di akhir. Folder `public/human-atlas/`, `push-icon-*` dan thumbnail galeri tidak disentuh. Gambar yang diunggah di portal (lampiran dan avatar) dikompres ke WebP di browser sebelum dikirim, lewat `lib/image-compress.ts`.

## Aset dan atribusi

Logo, screenshot permainan, serta foto tim disediakan untuk proyek ini. Beberapa portrait dan ilustrasi dibuat atau ditingkatkan dengan bantuan AI; catatan prompt tersedia pada folder aset terkait.

- Sumber foto fasilitas: [public/facilities/SOURCES.md](public/facilities/SOURCES.md).
- Referensi peta GTA V: [GTA Base](https://www.gtabase.com/grand-theft-auto-v/map-locations/).
- Tipografi: [Google Fonts](https://fonts.google.com/specimen/DM+Sans).

Lokasi peta merupakan referensi area jalan; pintu masuk spesifik server tidak ditandai. Situs ini merupakan proyek fiksi untuk GTA Roleplay, bukan penyedia layanan medis nyata.

## Lisensi

Kode sumber dilisensikan dengan [MIT License](LICENSE), copyright © 2026 Anton Epson, MD. Lisensi kode tidak memberikan hak tambahan atas merek, logo, screenshot permainan, foto pihak ketiga, atau aset lain yang dimiliki pihak lain. Hak aset tersebut tetap mengikuti pemilik dan lisensi masing-masing.

Announcement dan Trash tersedia di `/announcements` dan `/trash`. Untuk mengaktifkan database, realtime announcement, retensi 30 hari, dan cleanup lampiran, ikuti [panduan konfigurasi](docs/sprint-6.md) serta migration 011–013. Migration belum otomatis dijalankan oleh aplikasi.

## Preview report di mobile

Preview Surgery, Big Fire, Plastic Surgery, dan draft template mempertahankan lebar dokumen desktop (960 px). Patient Consent menggunakan lebar 794 px, termasuk halaman consent yang dibagikan. Pada layar kecil, geser area dokumen secara horizontal. Tombol **Fullscreen preview** membuka dialog memenuhi viewport, dengan scroll serta tombol tutup. Fullscreen memakai dialog sehingga tetap dapat digunakan pada browser mobile tanpa dukungan Fullscreen API. Perubahan teks di preview Surgery tetap tersinkron dengan draft.

Tombol **Open in new tab** di preview Surgery, Big Fire, dan Plastic Surgery membuka `/report-view`, yang merender PDF report halaman per halaman. Isi report diserahkan melalui `localStorage` browser ini (tidak dikirim ke server) dan dihapus otomatis setelah 24 jam.

Login di HP mencoba membuka aplikasi Discord; lihat [Login Discord di HP](#login-discord-di-hp). Tidak ada perubahan provider atau redirect produksi untuk fitur preview.

## Konsultasi civilian tanpa login

- Buka **Services → Consultation** dari navbar publik untuk membuka popup. Form berisi nama IC, jenis spesialis, tanggal dan jam WIB, username Discord, serta keluhan.
- Jalankan `supabase/migrations/035_civilian_consultations.sql` setelah migration 034 di project yang sesuai. API publik menggunakan `SUPABASE_SERVICE_ROLE_KEY` hanya di server, tidak pernah di browser.
- Di **Admin Panel → Member Assignment**, tambahkan posisi spesialis pada dokter di Medical Service. Pilih Anesthesiology, Psychiatry, Neurosurgery, Traumatology, atau Forensic Medicine. Jabatan dokter yang sudah ada dapat tetap dipilih bersama spesialisnya. Jenis spesialis tanpa dokter aktif tidak menerima permintaan.
- Pengiriman membuat permintaan dan notifikasi portal untuk dokter aktif dengan spesialis yang cocok dalam satu transaksi. Tidak mengirim Discord DM atau device push. Dokter membaca detail dari notifikasi dan menghubungi civilian untuk konfirmasi jadwal. Formulir staf, edit, dan perubahan status melalui endpoint lama sudah dinonaktifkan. Riwayat lama tidak dihapus.
- Tabel baru `civilian_consultations` menyimpan permintaan; `civilian_consultation_recipients` membatasi akses penerima; `civilian_consultation_limits` membatasi pengiriman hingga tiga kali per jam per alamat koneksi dan username Discord. Pengunjung anonim tidak mendapat akses baca tabel. Admin tetap dapat membaca permintaan. Validasi jadwal memakai WIB dan hanya menerima jadwal mendatang hingga 366 hari.
- Daftar portal dan latest appointments memakai sumber konsultasi civilian. Daftar penerima disimpan saat permintaan dikirim. Penugasan spesialis baru berlaku untuk permintaan berikutnya.
- Pada mobile, **Portal** dan **Visit Us** tersedia di burger menu. Fullscreen report memakai posisi viewport tanpa transform bawaan dialog agar dokumen tetap terpusat pada desktop.

Sebelum rilis, uji satu permintaan dummy di development setelah menetapkan dokter spesialis. Pastikan notifikasi diterima oleh akun tujuan dan detail tidak dapat dibuka oleh akun nonpenerima. Jangan menerapkan migration ke production sebelum deployment aplikasi siap menggunakan alur baru.

### Private civilian dashboard and specialist chat (migrations 036–037)

After migration 035, run `supabase/migrations/036_consultation_chat.sql`, then `supabase/migrations/037_consultation_specialty_routing.sql` in Supabase SQL Editor before using the updated public form. If 036 is already installed, run only 037.

- Assign **General Practitioner** or a specialty through the member position/specialty selector. Only active Medical Service members with these assignments appear in the public directory; existing members are not automatically assigned a specialty.
- The civilian selects a specialty only. All active Medical Service doctors assigned that specialty at submission receive the consultation and new-message notifications. Other specialties and inactive accounts do not receive them. Portal notifications are restricted to their recipient.
- Submission opens the floating Messaging panel without leaving the public page. Save the random secret link before leaving. With migration 040, messaging stays open until an assigned doctor marks the consultation complete; history remains readable for 72 hours afterward. Anyone with the link can access that conversation until history expires; it never grants staff portal access.
- The secret is exchanged from the URL fragment, removed from the address bar, and stored in a scoped HttpOnly cookie. The database stores its SHA-256 hash, inaccessible to portal users.
- The civilian and recipient doctors can send messages (2,000 characters, 20/minute per side). Chat uses WebSocket invalidations with a 15-second background recovery check. Civilian messages notify the recipient specialist team; doctor replies appear in the civilian dashboard. No Discord DM is sent.
- Previous consultations created under 035 remain readable by their recipients but have no guest chat capability. New submissions use the private-chat flow.

Validation: isolated PostgreSQL checks cover directory filtering, recipient isolation, secret access, both chat directions, denied unrelated access, and expiration. Live specialty-group verification requires migration 037 to be applied.

Migration 037 preserves existing conversations and their recipient lists; new submissions use specialty-group routing. The guest secret still grants access to exactly one conversation.


### Staff login verification (migration 038)

Run `038_verified_discord_membership.sql` with the matching application release. Existing sessions must log in again. Configure `DISCORD_GUILD_ID`, `DISCORD_PATIENT_ROLE_ID=1338835105841676322`, and a server-only `DISCORD_VERIFICATION_SECRET` of at least 32 characters. The old Visitor variable and optional verification switch are no longer used.

Every real login must pass Discord server membership verification. Patient is denied unless the account also holds a SAHD staff role (`STAFF_ROLE_IDS` in `lib/discord-membership.ts`, mirrored in migration `043_discord_staff_roles.sql`); e.g. Patient + Medical Student is permitted. Incomplete membership screening, an unavailable Discord API, or missing configuration denies login. Other server members are permitted; this is a Patient blocklist, not a staff-role allowlist. Local demo remains separate.

The OAuth callback registers a verified database session using the server-only service key. New portal profiles are created only after verification; an OAuth attempt can still leave a Supabase Auth record, which does not grant portal membership. Direct database access also requires a verified session. Removed members are not reactivated. Existing profiles are preserved, and role changes are checked at the next login (sessions last at most seven days).

Desktop OAuth stays in the same browser. On phones, the login page tries the installed Discord app first; see [Login Discord di HP](#login-discord-di-hp).


Discord assignments synchronized on successful login by migration 038:

| Discord role | ID | Website assignment |
| --- | --- | --- |
| Medical Service | `1382231790978076776` | Medical Service division |
| Fire Department | `1338831133747707974` | Fire Department division |
| Director | `1374658172450766908` | Director position |
| Doctor - General Practitioner | `1382224822699819048` | General Practitioner position |
| Doctor - Resident | `1382224741682778163` | Doctor Resident position |
| Doctor - Attending | `1338833106983194636` | Doctor Attending position |

Mapped positions are authoritative: losing a mapped Discord role removes its corresponding website position at next login. Unmapped positions/specialties are preserved only when valid for the resulting division. No mapped division leaves the member unassigned (Trainee). Having both mapped division roles rejects login with an actionable error. Teams, display names, badge numbers, and Admin/Superadmin access are unchanged. Changes are recorded in assignment audit and `profiles.discord_synced_at`. Offline members are not synchronized until they sign in; bulk or continuous sync requires a server bot and appropriate permissions.

### Login Discord di HP

- Di Android dan iPhone/iPad, halaman login menyiapkan alamat otorisasi sebelum tombol ditekan. `/api/auth/discord-app` hanya menerima URL authorize Supabase milik proyek ini, lalu mengembalikan URL `discord.com/oauth2/authorize` tujuannya.
- Android membuka `intent://…;scheme=discord;package=com.discord` dengan fallback ke URL https Discord. iPhone membuka `discord://`; jika aplikasi tidak mengambil alih dalam 2,5 detik, halaman beralih ke URL https di browser.
- Skema `discord://-/oauth2/authorize` **tidak didokumentasikan Discord** dan dapat berubah sewaktu-waktu. URL https selalu disimpan sebagai fallback, dan desktop tidak terpengaruh.
- **Risiko yang diketahui:** verifier PKCE tersimpan sebagai cookie di browser yang memulai login. Jika setelah otorisasi aplikasi Discord membuka callback di browser lain atau di in-app browser, penukaran kode gagal dan pengguna kembali ke `/login?error=callback`. Pengguna dapat mengulang login; jika gagal berulang, login dari browser desktop atau browser bawaan HP.
- Alamat disiapkan ulang setiap 8 menit dan berhenti setelah login dimulai, sehingga verifier tidak tertimpa. Uji di perangkat Android dan iPhone nyata sebelum rilis.

### Popup consultation and Messaging (migration 039)

Apply `supabase/migrations/039_consultation_messaging.sql` after 038 in development and production, together with this application release. It adds `discord_username` while preserving legacy numeric IDs, and replaces the submission function. The previous application cannot submit after this migration, so coordinate the migration with release activation.

- Public Services dropdown includes offered services, Consultation, and Doctors. Consultation opens an accessible dialog; legacy `/consultation` opens the same dialog over the homepage.
- Six specialties remain mapped to their existing portal assignments: General Practitioner, Neurosurgery, Psychiatry, Traumatology, Forensic Medicine, and Anesthesiology. Unavailable specialties are shown disabled.
- Discord usernames accept 2–32 lowercase letters, digits, underscores, or periods, with no consecutive periods. They are contact details, not proof of identity or authorization.
- Messaging lists up to eight recently accessed, still-active consultations per browser using HttpOnly cookies. Restore another device with its private link. Clearing device access deletes these cookies; saved private links remain valid until expiry.
- Chat displays the replying doctor's name, receives WebSocket updates, and guards against sending into another conversation when a different browser tab changes selection.
- Migration 039 originally expired links at the appointment. Migration 040 supersedes this: open consultations remain accessible until marked complete; completed history remains accessible for 72 hours.
- New form, Messaging, and Services menu labels follow the saved `sahd-language` preference, with English/Indonesian controls in the popup and inbox.
- No new environment variables. Run `npm test` and `npm run build`. Database validation must additionally exercise 039 against an isolated PostgreSQL instance and verify specialty recipients, expiry, and sender names.

### Realtime consultation chat

- Both civilian and doctor chat listen through Supabase Realtime Broadcast (WebSocket). The server publishes an empty `messages-changed` signal only after a successful authorized send. The browser then fetches messages through the existing access-controlled API.
- Opaque topics are derived server-side with HMAC, never from public conversation IDs alone. Broadcasts contain no message text, sender information, or secret link. Topics are not a replacement for authorization: expired or revoked API access still prevents reading/sending. WebSocket delivery needs no additional environment variable.
- A separate nonpersistent Supabase client handles broadcast subscriptions without changing the staff login session. A background check every 15 seconds and a reconnect/visibility check recover missed events. Failed broadcasts do not roll back an already saved message.
- Initial history, own sent messages, and incoming messages while near the bottom auto-scroll to the latest message. Reading older messages preserves the scroll position and shows a **New messages** button.
- Notification-driven refresh keeps the doctor detail and chat mounted. Existing messages and drafts remain during transient fetch errors. Silent refresh requests do not trigger the global navigation progress indicator.

### Consultation room and completion (migration 040)

Apply `supabase/migrations/040_consultation_completion.sql` after 039 in development and production before releasing this UI. The migration installs/enables `pg_cron` and schedules `sahd-consultation-history-cleanup` every minute. Run it as `postgres` in Supabase SQL Editor. If scheduler setup fails, the transaction rolls back rather than leaving cleanup silently disabled.

- Doctor portal uses a two-panel inbox: search/status/sort and consultation list on the left, patient details/request/chat on the right. Mobile shows one panel at a time with a back link.
- Only an active assigned recipient can **Mark as Complete**, through an authenticated database function. A repeat completion preserves the original timestamp. Send and completion both lock the consultation row to prevent messages being accepted after completion.
- Under migration 040, appointment time no longer closes chat. Migration 041 adds the automatic completion deadline described below. Existing uncompleted links regain access under the 040 rule. When marked complete, both sides become read-only immediately; their history remains available for exactly 72 hours from completion.
- RLS and the guest read function deny expired history even before cleanup runs. The minute-by-minute job deletes chat messages and invalidates the guest token, retaining the consultation record and completion audit fields (`completed_at`, `completed_by`, `history_delete_at`, `history_deleted_at`). No automatic reopen is provided.
- Inspect the job in Supabase Cron; physical deletion occurs on the next scheduled run after the 72-hour cutoff. Access is already denied at the cutoff. The job processes up to 500 expired consultations per run and safely retries.
- Validation covers assigned/unassigned completion, both senders blocked after completion, idempotence, open chat after appointment, read-only history during retention, exact RLS cutoff, message/token cleanup, retained consultation records, and desktop/mobile UI.

### Temporary Case Assistant suspension

Case Assistant is currently disabled by `CASE_ASSISTANT_ENABLED` in `lib/feature-flags.ts`. The portal navigation/search and tutorial do not offer it; its page displays a localized unavailable message. The API rejects both generation and translation with `503 FEATURE_DISABLED` before accessing accounts, quotas, or Gemini. Existing report drafts and saved reports are preserved. Re-enable the shared flag only when the feature is ready for release.

### Automatic consultation completion (migration 041)

Apply `supabase/migrations/041_consultation_auto_complete.sql` after 040 in development and production using Supabase SQL Editor as `postgres`. No application redeployment or new environment variable is required for this database-only change.

- An open consultation automatically completes **24 hours after its scheduled date and time in Asia/Jakarta (WIB)**. The existing minute-by-minute cleanup job completes overdue consultations before purging expired histories, up to 500 per run.
- Both doctor and civilian sends are rejected at the 24-hour cutoff, even before the scheduled job runs. Guest reads also expose the effective completed status immediately. Portal status is persisted on the next scheduled pass and refreshed by the existing chat refresh.
- Automatic completion records the cutoff itself, with `completed_by = null`. History remains readable until exactly 72 hours after that cutoff, then messages and the guest token are removed by the cleanup job. A delayed job never extends retention; older overdue consultations can therefore be completed and purged in the same pass.
- Earlier manual completion keeps its original time and 72-hour retention. A late manual click uses the automatic cutoff instead of extending retention. Repeat completion and cleanup are idempotent. The consultation request record remains stored.
- Isolated PostgreSQL validation covers the WIB deadline, the open grace period, both senders at/after cutoff, guest status and history expiry before cron, preservation of manual completion, late manual completion, role restrictions, RLS protection, and scheduled cleanup.
