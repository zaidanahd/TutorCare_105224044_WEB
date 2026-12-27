# Dokumen Teknis Modul 12 — Pengujian Otomatis

**Nama / NIM** : Ahmad Zaidan / 105224044  
**Program Studi** : Ilmu Komputer, Fakultas Sains dan Ilmu Komputer, Universitas Pertamina  
**Mata Kuliah** : Praktikum Pengembangan Aplikasi Web (052356) — Modul 12 / Pekan 13  
**Repositori** : [https://github.com/zaidanahd/TutorCare_105224044_WEB](https://github.com/zaidanahd/TutorCare_105224044_WEB)  
**Branch Kerja** : `praktikum/modul-12`  
**Perangkat Uji** : `vitest@^5.1.2`, `@vitest/coverage-v8@^5.1.2`, `@playwright/test@^1.66.1`, `tsx@^4.23.16`, `dotenv-cli@^11.1.0`

---

## 1. Strategi Pengujian

Penerapan pengujian otomatis pada **TutorCare (`tutorship-nextjs`)** mengikuti piramida pengujian: banyak *unit test* cepat tanpa dependensi luar pada lapisan bawah, *integration test* terhadap PostgreSQL uji (`produk_uji`) di lapisan tengah, dan sedikit *end-to-end (E2E) test* di peramban nyata Chromium pada lapisan atas untuk alur penuh dan halaman `async` Server Component.

### A. Tabel Pemetaan Fitur Inti ke Lapisan Uji

| Fitur Inti | Unit Test | Integration Test | End-to-End (E2E) Test | Skenario Negatif |
| --- | --- | --- | --- | --- |
| **Validasi Skema Item (`lib/skema.ts`)** | `lib/skema.test.ts`: panjang judul batas bawah/atas (`3` dan `80`), pemangkasan spasi (`.trim()`), validasi ID positif, penolakan field ekstra (`z.strictObject`). | Tidak perlu lapisan DB karena skema bersifat murni di memori. | Diwakili oleh formulir `/katalog/tambah` dan API `/api/v1/item`. | Judul `< 3` / `> 80` karakter, kategori di luar `enum`, *mass assignment* field `pemilikId`, ID `0`/`-5`/`"abc"`. |
| **Matriks Otorisasi & Server Actions (`lib/otorisasi.ts`, `app/dasbor/actions.ts`)** | `lib/otorisasi.test.ts` (izin `PENGGUNA` vs `ADMIN` & `cakupanItem`); `app/dasbor/actions.test.ts` (mock `@/lib/dal`, `@/lib/layanan/item`, `next/cache`). | Divalidasi bersama layanan DAL pada `tests/integrasi/dal-item.test.ts`. | `e2e/item.spec.ts` menguji `pengguna1` menambah item di `/katalog/tambah` lalu menghapusnya di `/dasbor`. | Panggil `buatItem` / `hapusItem` tanpa sesi, *spoofing* `pemilikId` lewat `FormData`, peran tidak berhak, duplikat judul (`P2002`), relasi ulasan (`P2003`). |
| **Layanan DAL Item & Kepemilikan (`lib/layanan/item.ts`)** | Fungsi mock pada unit test Server Action. | `tests/integrasi/dal-item.test.ts`: `daftarItemMilik`, `ambilItemMilik`, `buatItemMilik`, `hapusItemMilik`, dan `cariItem` ke PostgreSQL `produk_uji`. | Verifikasi `/dasbor` pada `e2e/item.spec.ts` dan API `/api/v1/item/9002` pada `e2e/akses.spec.ts`. | IDOR baca/hapus item milik pengguna lain (`ambilItemMilik` mengembalikan `null`, `hapusItemMilik` mengembalikan `false`), `cariItem` menyembunyikan item `tersedia: false`. |
| **Kontrol Akses Endpoint & Halaman Terproteksi** | `tests/api/item-idor.test.ts`, `tests/api/aksesitem.test.ts`. | `tests/api/item.test.ts`, `tests/api/item-id.test.ts`. | `e2e/akses.spec.ts`: verifikasi redirect halaman, `GET/PATCH/DELETE` dengan `storageState` berbeda di `next start`. | Tamu ke `/dasbor` & `/katalog/tambah` (redirect `/masuk`), tamu ke API (`401`), `PENGGUNA` ke `/api/v1/pengguna` (`403`), `pengguna1` ke item `9002` (`404`). |
| **Integrasi Eksternal Cuaca (`lib/eksternal/cuaca.ts`)** | `tests/eksternal/cuaca.test.ts` & `tests/api/cuaca.test.ts` (`vi.stubGlobal("fetch", ...)`). | Tidak memanggil API eksternal asli (pakai `CUACA_API_URL` `.invalid` di `.env.test`). | Berjalan aman dengan fallback saat `webServer` uji aktif. | Respons `503`, payload berubah skema, dan `TimeoutError` mengembalikan `null`. |

### B. Alasan Pemilihan Lapisan untuk Setiap Fitur

1. **Validasi Skema & Matriks Otorisasi di Lapisan Unit:** Kedua modul tidak bergantung pada I/O jaringan maupun basis data, sehingga ratusan kasus batas dan *mass assignment* dapat diuji dalam hitungan milidetik.
2. **Server Action di Lapisan Unit dengan `vi.mock`:** `buatItem` dan `hapusItem` memanggil `headers()` (via `ambilSesi`), `prisma`, dan `revalidatePath`/`revalidateTag`. Dengan memalsukan modul tersebut memakai `vi.mock`, perilaku penolakan sesi kosong dan pengabaian `pemilikId` dari `FormData` dapat diisolasi secara deterministik.
3. **DAL Item di Lapisan Integrasi (`PostgreSQL` `produk_uji`):** Ketentuan `cakupanItem(p)` pada query Prisma (`where: { id, ...cakupanItem(p) }`) serta perilaku `ILIKE` pada `cariItem` hanya bermakna jika dieksekusi langsung terhadap mesin PostgreSQL nyata.
4. **Halaman `async` Server Component & Kontrol Akses HTTP Penuh di Playwright E2E:** Sesuai panduan resmi Next.js, *async* Server Component (seperti `/dasbor` dan `/katalog/tambah`) serta integrasi *cookie* Better Auth pada `next build && next start` diuji menyeluruh di peramban Chromium nyata, termasuk pembuktian penolakan HTTP (`401`, `403`, `404`) langsung pada endpoint.

---

## 2. Konfigurasi dan Data Uji

### A. Konfigurasi Vitest Dua Project ([`vitest.config.mts`](../../vitest.config.mts))

Konfigurasi Vitest memisahkan berkas uji ke dalam dua `projects` dalam satu berkas agar seluruh pengujian berbagi `loadEnv(mode, process.cwd(), "")` (memuat `.env.test` saat `mode = "test"`) dan konfigurasi cakupan V8 (`thresholds: { lines: 70, branches: 60 }`):

- **Project `unit`:** Menjalankan `lib/**/*.test.ts`, `app/**/*.test.ts`, `tests/api/**/*.test.ts`, `tests/aksi/**/*.test.ts`, `tests/eksternal/**/*.test.ts`, dan `tests/*.test.ts` dengan `environment: "node"`.
- **Project `integrasi`:** Menjalankan `tests/integrasi/**/*.test.ts` dengan `setupFiles: ["./tests/setup-integrasi.ts"]` dan `fileParallelism: false`.
- **Alasan `fileParallelism: false`:** Pengujian integrasi berbagi satu basis data PostgreSQL uji (`produk_uji`) yang dikosongkan (`bersihkanDb()`) setiap sebelum kasus uji (`beforeEach`). Jika dijalankan paralel antar berkas/worker, proses `DELETE` pada satu berkas akan menghapus data akun atau item yang sedang diuji oleh berkas lain dan menimbulkan *race condition* atau galat *unique constraint*.

### B. Basis Data Uji Terpisah, Penjaga `DATABASE_URL`, Fixture, dan Seed Sintetis

- **Isolasi Basis Data & Environment:** Basis data khusus `produk_uji` dibuat pada PostgreSQL lokal, terpisah dari basis data pengembangan (`tutorcare_db`). Templat aman disimpan di [`.env.test.example`](../../.env.test.example), sedangkan nilai koneksi, `SANDI_UJI`, `BETTER_AUTH_SECRET`, dan `BETTER_AUTH_URL="http://localhost:3100"` diletakkan di `.env.test` yang diabaikan oleh [`.gitignore`](../../.gitignore) (bersama `coverage/`, `.vitest/`, `test-results/`, `playwright-report/`, dan `playwright/.auth/`).
- **Penjaga Keamanan Setup ([`tests/setup-integrasi.ts`](../../tests/setup-integrasi.ts)):**
  1. Memalsukan modul `server-only` (`vi.mock("server-only", () => ({}))`) agar DAL/Prisma dapat diimpor di Vitest.
  2. Memeriksa `process.env.DATABASE_URL` wajib memuat substring `"_uji"`; eksekusi langsung dihentikan dengan `Error` jika tidak mengarah ke basis data uji.
  3. Mendaftarkan `afterAll(async () => await prisma.$disconnect())` agar koneksi PostgreSQL ditutup bersih.
- **Fixture Sintetis ([`tests/fixture.ts`](../../tests/fixture.ts)):** Menyediakan `bersihkanDb()`, `buatAkunUji()` (mendaftar melalui `auth.api.signUpEmail` agar entri `user` + `account` Better Auth lengkap dengan hash `scrypt`, lalu memperbarui `role` menjadi `"ADMIN"` jika diperlukan), dan `buatItemUji()`. Seluruh akun memakai domain cadangan `@uji.local` tanpa data pengguna asli.
- **Seed E2E ([`prisma/seed-uji.ts`](../../prisma/seed-uji.ts)):** Memastikan keberadaan `DATABASE_URL` mengandung `_uji`, mengosongkan tabel uji, lalu membuat 3 akun sintetis (`pengguna1@uji.local` (`PENGGUNA`), `pengguna2@uji.local` (`PENGGUNA`), dan `admin@uji.local` (`ADMIN`)) beserta 2 item sintetis dengan ID deterministik (`id: 9001` `"Item Uji Satu"` milik `pengguna1`, dan `id: 9002` `"Item Uji Dua"` `tersedia: false` milik `pengguna2`) serta menyinkronkan *sequence* autoincrement PostgreSQL agar insert baru dari E2E tidak bertabrakan dengan ID `9001`/`9002`.

### C. Konfigurasi Playwright ([`playwright.config.ts`](../../playwright.config.ts))

- **`setup` Project ([`e2e/auth.setup.ts`](../../e2e/auth.setup.ts)):** Melakukan login nyata lewat `/masuk` sekali per akun (`pengguna1`, `pengguna2`, `admin`) lalu menyimpan *cookie* sesi masing-masing ke `playwright/.auth/pengguna1.json`, `playwright/.auth/pengguna2.json`, dan `playwright/.auth/admin.json`.
- **`storageState` Isolation:** Uji alur inti (`e2e/item.spec.ts`) memakai `test.use({ storageState: "playwright/.auth/pengguna1.json" })`, sementara uji akses tidak sah (`e2e/akses.spec.ts`) memakai konteks tanpa `storageState` (tamu) maupun konteks terpisah per peran (`pengguna1` vs `admin`).
- **`webServer`:** Menjalankan build produksi `npm run build && npx next start -p 3100` dengan environment dari `.env.test` (port `3100` agar terpisah dari server pengembangan `3000`), `workers: 1`, `forbidOnly: !!process.env.CI`, `retries: process.env.CI ? 1 : 0`, `reuseExistingServer: !process.env.CI`, serta reporter `list` dan `html`.

---

## 3. Hasil Vitest

### A. Keluaran `npm run test:unit` (10 Berkas, 53 Uji Lulus)

```text
> tutorship-nextjs@0.1.0 test:unit
> vitest run --project unit

 ✓  unit  tests/api/aksesitem.test.ts (7 tests) 537ms
 ✓  unit  tests/api/item.test.ts (7 tests) 650ms
 ✓  unit  tests/api/item-id.test.ts (10 tests) 459ms
 ✓  unit  tests/aksi/hapus-item.test.ts (3 tests) 269ms
 ✓  unit  tests/api/item-idor.test.ts (3 tests) 57ms
 ✓  unit  tests/eksternal/cuaca.test.ts (4 tests) 37ms
 ✓  unit  app/dasbor/actions.test.ts (7 tests) 32ms
 ✓  unit  tests/api/cuaca.test.ts (2 tests) 29ms
 ✓  unit  lib/skema.test.ts (7 tests) 10ms
 ✓  unit  lib/otorisasi.test.ts (3 tests) 6ms

 Test Files  10 passed (10)
      Tests  53 passed (53)
   Duration  5.53s
```

### B. Keluaran `npm run test:integrasi` (1 Berkas, 4 Uji Lulus)

```text
> tutorship-nextjs@0.1.0 test:integrasi
> vitest run --project integrasi

 ✓  integrasi  tests/integrasi/dal-item.test.ts (4 tests) 1861ms
   ✓ integrasi DAL item & cakupan kepemilikan (PostgreSQL) (4)
     ✓ daftarItemMilik dan ambilItemMilik hanya mengembalikan item milik pengguna terkait 755ms
     ✓ hapusItemMilik menolak pengguna lain (IDOR) dan mengizinkan pemilik serta ADMIN 398ms
     ✓ buatItemMilik menyimpan item dengan pemilikId dari objek Pengguna sesi 349ms
     ✓ cariItem hanya menampilkan item tersedia dan cocok kata kunci (case-insensitive) 353ms

 Test Files  1 passed (1)
      Tests  4 passed (4)
   Start at  18:06:44
   Duration  3.10s
```

### C. Bukti Uji Berubah Merah Ketika Kontrol Dirusak dengan Sengaja

1. **Uji Unit Server Action (`app/dasbor/actions.ts` -> `app/dasbor/actions.test.ts`):**
   - **Perusakan kontrol sementara:** Pada fungsi `buatItem`, argumen pemilik ke `buatItemMilik` diubah sementara agar membaca `mentah.pemilikId` dari `FormData` (`{ ...p, id: String(mentah.pemilikId ?? p.id) }`).
   - **Keluaran gagal yang tertangkap Vitest:**

```text
 ❯  unit  app/dasbor/actions.test.ts (5 tests | 1 failed) 423ms
   ❯ Server Action app/dasbor/actions (5)
     ✓ buatItem menolak permintaan tanpa sesi tanpa memanggil layanan DB 200ms
     × buatItem mengabaikan pemilikId dari FormData dan memakai sesi 173ms
     ✓ buatItem mengembalikan galat validasi jika judul terlalu pendek 34ms
     ✓ hapusItem menolak pengguna tanpa sesi dan menolak objek bukan miliknya 7ms
     ✓ hapusItem menghapus item milik sendiri dan memanggil revalidatePath 3ms

FAIL   unit  app/dasbor/actions.test.ts > Server Action app/dasbor/actions > buatItem mengabaikan pemilikId dari FormData dan memakai sesi
AssertionError: expected "vi.fn()" to be called with arguments: [ { id: 'u-asli', …(1) }, { …(4) } ]
-     "id": "u-asli",
+     "id": "u-korban-spoof",
```

2. **Uji Integrasi DAL (`lib/otorisasi.ts` -> `tests/integrasi/dal-item.test.ts`):**
   - **Perusakan kontrol sementara:** Fungsi `cakupanItem(p)` di `lib/otorisasi.ts` diubah sementara agar mengembalikan `{}` untuk semua peran (menghapus filter `{ pemilikId: p.id }`).
   - **Keluaran gagal yang tertangkap Vitest:**

```text
 ❯  integrasi  tests/integrasi/dal-item.test.ts (3 tests | 2 failed) 1811ms
   ❯ integrasi DAL item & cakupan kepemilikan (PostgreSQL) (3)
     × daftarItemMilik dan ambilItemMilik hanya mengembalikan item milik pengguna terkait 1011ms
     × hapusItemMilik menolak pengguna lain (IDOR) dan mengizinkan pemilik serta ADMIN 383ms
     ✓ buatItemMilik menyimpan item dengan pemilikId dari objek Pengguna sesi 413ms

FAIL   integrasi  tests/integrasi/dal-item.test.ts > ... > daftarItemMilik dan ambilItemMilik hanya mengembalikan item milik pengguna terkait
AssertionError: expected [ 'Sensor Debu U2', 'Turbin Angin U1' ] to deeply equal [ 'Turbin Angin U1' ]

FAIL   integrasi  tests/integrasi/dal-item.test.ts > ... > hapusItemMilik menolak pengguna lain (IDOR) dan mengizinkan pemilik serta ADMIN
AssertionError: expected true to be false // Object.is equality
```

Kedua kontrol kemudian dikembalikan ke implementasi semula dan diverifikasi kembali lulus 100%.

---

## 4. Hasil Playwright

### A. Keluaran `CI=1` (`npm run uji:semua` -> `playwright test`)

```text
Running 7 tests using 1 worker

  ok 1 [setup] › e2e\auth.setup.ts:12:1 › masuk sebagai 3 akun uji dan simpan storageState (2.4s)
  ok 2 [chromium] › e2e\akses.spec.ts:4:3 › kontrol akses & otorisasi E2E › tanpa login diarahkan ke /masuk untuk halaman terlindungi (540ms)
  ok 3 [chromium] › e2e\akses.spec.ts:14:3 › kontrol akses & otorisasi E2E › tanpa login menerima 401 pada endpoint terproteksi (210ms)
  ok 4 [chromium] › e2e\akses.spec.ts:26:3 › kontrol akses & otorisasi E2E › PENGGUNA ditolak 403 saat mengakses daftar pengguna (204ms)
  ok 5 [chromium] › e2e\akses.spec.ts:40:3 › kontrol akses & otorisasi E2E › IDOR: pengguna1 mendapat 404 atas item 9002 milik pengguna2 (55ms)
  ok 6 [chromium] › e2e\akses.spec.ts:62:3 › kontrol akses & otorisasi E2E › ADMIN mendapat 200 untuk daftar pengguna dan item milik pengguna lain (38ms)
  ok 7 [chromium] › e2e\item.spec.ts:5:1 › alur inti pengguna1: melihat dasbor, menambah item, lalu menghapusnya (2.1s)

  7 passed (20.3s)
```

### B. Tangkapan Layar Laporan HTML Playwright

![Laporan HTML Playwright Modul 12](../bukti/playwright-report-modul-12.png)

### C. Tabel Skenario Akses Tidak Sah (dan Kontrol Positif)

| Skenario | Permintaan HTTP / Halaman | Akun / `storageState` | Status Diharapkan | Status Aktual & Asersi Tambahan |
| --- | --- | --- | --- | --- |
| **Tanpa login (halaman)** | `GET /dasbor` & `GET /katalog/tambah` | Tamu (tanpa `storageState`) | Redirect `/masuk` | **Lulus**: URL akhir cocok dengan `/\/masuk/` |
| **Tanpa login (API)** | `GET /api/v1/pengguna` & `PATCH /api/v1/item/9001` | Tamu (tanpa `storageState`) | `401` | **Lulus**: Kedua respons berstatus persis `401 Unauthorized` |
| **Peran salah (`PENGGUNA`)** | `GET /api/v1/pengguna` | `pengguna1@uji.local` (`PENGGUNA`) | `403` | **Lulus**: Status `403`, badan respons tidak memuat `pengguna2@uji.local` |
| **IDOR (`pengguna1` -> milik `pengguna2`)** | `GET`, `PATCH`, `DELETE /api/v1/item/9002` | `pengguna1@uji.local` (`PENGGUNA`) | `404` | **Lulus**: Ketiga metode mengembalikan `404`, badan tidak membocorkan `"Item Uji Dua"` |
| **Kontrol positif (`ADMIN`)** | `GET /api/v1/pengguna` & `GET /api/v1/item/9002` | `admin@uji.local` (`ADMIN`) | `200` | **Lulus**: Keduanya `200 OK`; daftar pengguna memuat minimal 3 akun uji |

---

## 5. Cakupan Kode dan Audit Dependensi

### A. Ringkasan Laporan Cakupan Kode (`npm run test:cakupan`)

Pengujian cakupan dijalankan dengan `@vitest/coverage-v8` atas 11 berkas uji (57 tes lulus) dan melewati ambang batas (`lines: 70%`, `branches: 60%`):

```text
 % Coverage report from v8
---------------|---------|----------|---------|---------|-------------------
File           | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s 
---------------|---------|----------|---------|---------|-------------------
All files      |   91.25 |    83.33 |   91.66 |   91.25 |                   
 app/dasbor    |   94.59 |    80.76 |     100 |   94.59 |                   
  actions.ts   |   94.59 |    80.76 |     100 |   94.59 | 56,91             
 lib           |     100 |      100 |     100 |     100 |                   
  otorisasi.ts |     100 |      100 |     100 |     100 |                   
  skema.ts     |     100 |      100 |     100 |     100 |                   
 lib/eksternal |     100 |     87.5 |     100 |     100 |                   
  cuaca.ts     |     100 |     87.5 |     100 |     100 | 19                
 lib/layanan   |   54.54 |      100 |   83.33 |   54.54 |                   
  item.ts      |   54.54 |      100 |   83.33 |   54.54 | 9-14              
---------------|---------|----------|---------|---------|-------------------
```

- **Analisis baris belum tercakup:**
  - [`app/dasbor/actions.ts`](../../app/dasbor/actions.ts#L56) & [`L91`](../../app/dasbor/actions.ts#L91): Cabang `throw e;` untuk galat basis data tak terduga selain `P2002` (duplikat judul) dan `P2003` (relasi ulasan). Seluruh cabang validasi sesi, izin, Zod, serta galat domain (`P2002`/`P2003`) sudah tercakup.
  - [`lib/eksternal/cuaca.ts`](../../lib/eksternal/cuaca.ts#L19): Cabang fallback koordinat default saat `CUACA_API_URL` tidak disetel; pada `.env.test` variabel tersebut disetel ke host `.invalid`.
  - [`lib/layanan/item.ts`](../../lib/layanan/item.ts#L9-L14): Fungsi `daftarItemPublik()` menggunakan direktif `"use cache"` (`cacheLife`, `cacheTag`) Next.js 16 yang diverifikasi melalui build produksi serta alur katalog E2E, sedangkan seluruh fungsi otorisasi dan pencarian (`daftarItemMilik`, `ambilItemMilik`, `buatItemMilik`, `hapusItemMilik`, `cariItem`) sudah 100% tercakup pada project `integrasi`.

### B. Keluaran `npm audit` dan Tindak Lanjut

Pemeriksaan dependensi produksi disimpan pada [`docs/bukti/audit-modul-12.txt`](../bukti/audit-modul-12.txt):

```text
> npm audit --omit=dev --audit-level=high > docs/bukti/audit-modul-12.txt
AUDIT_EXIT=0
found 0 vulnerabilities
```

- **Tindak lanjut:** Tidak terdapat kerentanan tingkat `high` maupun `critical` pada dependensi produksi (kode keluar `0`). Pembaruan paket berkala telah diotomatiskan menggunakan Dependabot.

### C. Konfigurasi Dependabot ([`.github/dependabot.yml`](../../.github/dependabot.yml))

```yaml
version: 2
updates:
  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "weekly"
    open-pull-requests-limit: 5
```

---

## 6. Kendala dan Penyelesaian

1. **Prerender Build Error Next.js 16 (`cacheComponents: true`) pada Halaman yang Membaca Database:**
   - *Kendala:* Saat `playwright.config.ts` menjalankan `npm run build`, rute [`app/bookings/page.tsx`](../../app/bookings/page.tsx), [`app/page.tsx`](../../app/page.tsx), [`app/tutors/page.tsx`](../../app/tutors/page.tsx), [`app/tutors/[id]/page.tsx`](../../app/tutors/[id]/page.tsx), dan [`app/tutors/[id]/edit/page.tsx`](../../app/tutors/[id]/edit/page.tsx) gagal prerender dengan galat `Next.js encountered the unstable value new Date() while prerendering` karena memanggil `prisma.*` langsung tanpa `<Suspense>` pada mode `cacheComponents: true`.
   - *Penyelesaian:* Memindahkan kueri Prisma di kelima halaman tersebut ke komponen `async` terpisah yang diawali `await connection()` (`next/server`) dan dibungkus batas `<Suspense>` sehingga `npm run build` selesai tanpa galat.
2. **Urutan Eksekusi `npm run uji:semua` Menimbulkan `User not found` di Playwright Setup:**
   - *Kendala:* Ketika `npm run db:uji` dijalankan sebelum `npm run test:cakupan`, suite `integrasi` dan unit DB di Vitest menjalankan `bersihkanDb()` (`DELETE FROM "user"`) sehingga menghapus akun `pengguna1@uji.local`, `pengguna2@uji.local`, dan `admin@uji.local` sebelum `playwright test` berjalan.
   - *Penyelesaian:* Mengatur urutan skrip `uji:semua` di [`package.json`](../../package.json#L19) menjadi `npm run lint && npx tsc --noEmit && npm run test:cakupan && npm run db:uji && npm run e2e` agar `db:uji` selalu me-reseed `produk_uji` tepat sebelum Playwright E2E berjalan.
3. **`tests/eksternal/cuaca.test.ts` Tidak Terjaring Project `unit` Awal:**
   - *Kendala:* Pada eksekusi awal `test:cakupan`, cakupan `lib/eksternal/cuaca.ts` tercatat `0%` karena pola `include` project `unit` belum memasukkan `tests/eksternal/**/*.test.ts`.
   - *Penyelesaian:* Menambahkan `"tests/eksternal/**/*.test.ts"` pada `include` project `unit` di [`vitest.config.mts`](../../vitest.config.mts), sehingga cakupan naik dari `58.75%` menjadi `91.25%` Lines dan `83.33%` Branches.
4. **Pembatasan `prisma migrate reset --force` di Lingkungan AI & Penambahan ESLint Ignore:**
   - *Kendala:* Prisma 7 memblokir eksekusi otomatis `migrate reset --force` tanpa konfirmasi interaktif saat dijalankan oleh agen, dan `eslint .` sempat memindai artefak hasil `coverage/` (`coverage/init.js` dan `coverage/theme.js`).
   - *Penyelesaian:* Menggunakan `prisma migrate deploy` (yang non-destruktif) diikuti `prisma/seed-uji.ts` (yang membersihkan tabel uji secara eksplisit) pada `db:uji`, serta menambahkan `coverage/**`, `playwright-report/**`, dan `test-results/**` ke `globalIgnores` pada [`eslint.config.mjs`](../../eslint.config.mjs).

---

## 7. Catatan Pemanfaatan AI

- **Alat yang digunakan:** Asisten AI pengkodean (Antigravity / Gemini) pada lingkungan lokal.
- **Bagian yang dibantu:** Penyusunan konfigurasi [`vitest.config.mts`](../../vitest.config.mts), [`playwright.config.ts`](../../playwright.config.ts), dan [`.github/dependabot.yml`](../../.github/dependabot.yml); penulisan unit test ([`lib/skema.test.ts`](../../lib/skema.test.ts), [`lib/otorisasi.test.ts`](../../lib/otorisasi.test.ts), [`app/dasbor/actions.test.ts`](../../app/dasbor/actions.test.ts)); penulisan fixture & integration test ([`tests/setup-integrasi.ts`](../../tests/setup-integrasi.ts), [`tests/fixture.ts`](../../tests/fixture.ts), [`tests/integrasi/dal-item.test.ts`](../../tests/integrasi/dal-item.test.ts)); seed dan skrip E2E ([`prisma/seed-uji.ts`](../../prisma/seed-uji.ts), [`e2e/auth.setup.ts`](../../e2e/auth.setup.ts), [`e2e/item.spec.ts`](../../e2e/item.spec.ts), [`e2e/akses.spec.ts`](../../e2e/akses.spec.ts)); serta perbaikan batas `<Suspense>` + `connection()` untuk kompatibilitas build Next.js 16.
- **Cara verifikasi:**
  1. Memeriksa bahwa tidak ada kredensial asli, sandi DB, maupun folder `.lab/`/`playwright/.auth/` yang ikut ter-commit lewat `.gitignore` dan `.env.test.example`.
  2. Membuktikan uji benar-benar sensitif terhadap regresi dengan **merusak kontrol secara sengaja** dua kali (mengubah `buatItem` untuk memakai `pemilikId` dari formulir dan menghapus filter `pemilikId` pada `cakupanItem`), lalu memverifikasi Vitest gagal dengan pesan asersi yang tepat sebelum memulihkan kode.
  3. Menjalankan penuh `$env:CI = "1"; npm run uji:semua` (`eslint .` -> `0` errors, `npx tsc --noEmit` -> `0` errors, Vitest `11` berkas / `57` tes lulus dengan cakupan `91.25%` lines & `83.33%` branches, `db:uji` -> `seed` selesai, dan Playwright `7/7` lulus terhadap `next build && next start`) serta `npm audit --omit=dev --audit-level=high` (`found 0 vulnerabilities`).
