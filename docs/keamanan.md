# Kebijakan Keamanan & Matriks Akses — TutorCare

Dokumen ini merangkum matriks kontrol akses (*role-based* dan *ownership-based access control*) yang ditegakkan pada sisi server aplikasi TutorCare melalui [`lib/otorisasi.ts`](../lib/otorisasi.ts), [`lib/dal.ts`](../lib/dal.ts), dan [`lib/layanan/item.ts`](../lib/layanan/item.ts).

## 1. Matriks Akses (`resource:aksi`)

Prinsip dasar yang digunakan adalah **deny-by-default**: setiap izin yang tidak tercantum untuk suatu peran otomatis ditolak.

| Izin (`resource:aksi`) | Tamu (Belum Masuk) | `PENGGUNA` | `ADMIN` | Kode Status Penolakan |
| --- | :---: | :---: | :---: | --- |
| `item:baca-publik` | Ya | Ya | Ya | — |
| `item:baca-milik` | `401` (UI: redirect `/masuk`) | Ya *(hanya milik sendiri)* | Ya *(semua item)* | `401` / `404` |
| `item:buat` | `401` | Ya | Ya | `401` / `403` |
| `item:ubah-milik` | `401` | Ya *(hanya milik sendiri)* | Ya *(semua item)* | `401` / `404` |
| `item:hapus-milik` | `401` | Ya *(hanya milik sendiri)* | Ya *(semua item)* | `401` / `404` |
| `item:kelola-semua` | `401` | `403` / `404` | Ya | `401` / `403` |
| `pengguna:lihat` | `401` | `403` | Ya | `401` / `403` |
| `pengguna:ubah-peran` | `401` | `403` | Ya | `401` / `403` |

## 2. Aturan Kepemilikan dan Kode Status Penolakan

- **Kolom Kepemilikan:** Model `Item` menyimpan kolom opsional `pemilikId String?` dengan indeks `@@index([pemilikId])` yang merujuk ke `User.id`. Nilai `pemilikId` selalu diisi di server dari sesi terverifikasi (`p.id`), tidak pernah dari form atau payload klien.
- **Cakupan Data (`cakupanItem(p)`):**
  - Jika `boleh(p, "item:kelola-semua")` bernilai `true` (`ADMIN`), cakupan mengembalikan `{}` sehingga seluruh item dapat dikelola.
  - Selain `ADMIN`, cakupan selalu membatasi kueri/mutasi Prisma dengan `{ pemilikId: p.id }`.
- **Arti Kode Status Penolakan:**
  - **`401 Unauthorized`:** Klien tidak memiliki sesi yang sah (belum masuk atau cookie palsu/kedaluwarsa).
  - **`403 Forbidden`:** Klien sudah terautentikasi dengan sesi sah, tetapi perannya tidak memiliki izin untuk aksi/endpoint tingkat peran tersebut (contoh: `PENGGUNA` mengakses `GET /api/v1/pengguna`).
  - **`404 Not Found`:** Objek dengan `id` tertentu tidak ditemukan **atau** bukan milik pengguna yang sedang masuk. Pemilihan `404` mencegah kebocoran informasi keberadaan *resource* (*existence oracle*) milik pengguna lain.

## 3. Arsitektur Pertahanan Berlapis

1. **Lapisan Optimistik (`proxy.ts`):** Hanya mengecek keberadaan cookie sesi pada `["/dasbor/:path*", "/admin/:path*"]` untuk UX redirect cepat; bukan penghalang keamanan.
2. **Data Access Layer (`lib/dal.ts`):** Memverifikasi sesi ke database via `auth.api.getSession({ headers: await headers() })` yang di-deduplikasi per request dengan `React.cache()`.
3. **Matriks Izin & Cakupan (`lib/otorisasi.ts`):** Murni TypeScript tanpa dependensi server.
4. **Layanan Data (`lib/layanan/item.ts`), Server Actions, dan Route Handlers:** Menegakkan `ambilSesi()`, `boleh()`, dan `cakupanItem()` langsung di setiap pintu masuk mutasi dan pembacaan data privat.

## 4. Tabel Risiko OWASP Top 10:2025 & Bukti Mitigasi (Modul 11)

| Kategori | Ancaman pada Produk | Kontrol Mitigasi | Bukti Sebelum | Bukti Sesudah |
| --- | --- | --- | --- | --- |
| **A01 Broken Access Control** | Budi mengubah item milik Ani (`id: 9`) lewat `PATCH /api/v1/item/[id]` | `ambilSesi()`, validasi Zod `z.strictObject`, `updateMany` + `pemilikId` / `ADMIN` | [`docs/bukti/a01-sebelum.txt`](bukti/a01-sebelum.txt) (`200 OK`) | [`docs/bukti/a01-sesudah.txt`](bukti/a01-sesudah.txt) (`404 Not Found`), [`tests/api/item-idor.test.ts`](../tests/api/item-idor.test.ts) |
| **A05 Injection (SQL)** | Payload `%' OR 1=1-- ` pada pencarian `?q=` membocorkan item `tersedia = false` | Prisma `findMany` (`contains`, `mode: "insensitive"`, `take: 50`) + Zod `max(50)` | [`docs/bukti/a05-sqlsebelum.txt`](bukti/a05-sqlsebelum.txt) | [`docs/bukti/a05-sql-sesudah.txt`](bukti/a05-sql-sesudah.txt) (`[]`) |
| **A05 Injection (XSS)** | Payload `<img src=x onerror=...>` pada deskripsi `/katalog/[id]` mengeksekusi alert | Render teks standar React `{item.deskripsi}` + `whitespace-pre-line`, tanpa `dangerouslySetInnerHTML` | [`docs/bukti/a05-xss-sebelum.png`](bukti/a05-xss-sebelum.png) (`XSS localhost`) | [`docs/bukti/a05-xss-sesudah.png`](bukti/a05-xss-sesudah.png) (teks literal) |
| **A02 Security Misconfiguration** | 4 *security header* hilang dan `X-Powered-By: Next.js` terekspos | `poweredByHeader: false` & `headers()` (CSP, `nosniff`, `Referrer-Policy`, `Permissions-Policy`) di `next.config.ts` | [`docs/bukti/a02-sebelum.txt`](bukti/a02-sebelum.txt) (`exit 1`) | [`docs/bukti/a02-sesudah.txt`](bukti/a02-sesudah.txt) (`exit 0`) |
| **A03 Software Supply Chain** | Potensi paket rentan atau instalasi tidak konsisten | `package-lock.json` ter-commit, `npm audit --omit=dev --audit-level=high`, `npm audit signatures` | [`docs/bukti/a03-sebelum.txt`](bukti/a03-sebelum.txt) | [`docs/bukti/a03-sesudah.txt`](bukti/a03-sesudah.txt) (`0 vulnerabilities`) |
| **A07 Authentication Failures** | Percobaan tebak kata sandi `/api/auth/sign-in/email` tanpa batas | `rateLimit` (`enabled: true`, `window: 60`, `max: 5` pada `/sign-in/email`) di `lib/auth.ts` + pesan galat netral | [`docs/bukti/a07-sebelum.txt`](bukti/a07-sebelum.txt) (`8×401`) | [`docs/bukti/a07-sesudah.txt`](bukti/a07-sesudah.txt) (`5×401`, `3×429` + `x-retry-after: 60`) |
| **A09 Security Logging** | Kegagalan login dan akses ditolak tidak meninggalkan jejak terstruktur | `catatKejadian` JSON satu baris & `samarkanEmail` di `lib/log-keamanan.ts` | Tidak ada log kejadian | [`docs/bukti/a09-sesudah.txt`](bukti/a09-sesudah.txt) (`login_gagal` & `akses_ditolak`) |

## 5. Verifikasi Pengujian Otomatis & Audit Dependensi (Modul 12)

- **Unit Test Matriks Otorisasi ([`lib/otorisasi.test.ts`](../lib/otorisasi.test.ts)):** Memverifikasi `PENGGUNA` hanya diizinkan pada `item:buat` (`true`) dan ditolak pada `item:kelola-semua`, `pengguna:lihat`, serta `pengguna:ubah-peran` (`false`), sementara `ADMIN` diizinkan untuk seluruh izin dan cakupan `{}` vs `{ pemilikId: p.id }` (3/3 lulus).
- **Unit Test Server Action ([`app/dasbor/actions.test.ts`](../app/dasbor/actions.test.ts)):** Memastikan `buatItem` dan `hapusItem` menolak permintaan tanpa sesi serta mengabaikan field `pemilikId` yang disisipkan melalui `FormData` (7/7 lulus).
- **Integration Test DAL ([`tests/integrasi/dal-item.test.ts`](../tests/integrasi/dal-item.test.ts)):** Memverifikasi kueri PostgreSQL uji (`produk_uji`) membatasi `daftarItemMilik`, `ambilItemMilik`, dan `hapusItemMilik` berdasarkan `pemilikId` (4/4 lulus).
- **End-to-End Test Akses Tidak Sah ([`e2e/akses.spec.ts`](../e2e/akses.spec.ts)):** Memastikan di peramban nyata (`http://localhost:3100`):
  - Tamu mengakses `/dasbor` & `/katalog/tambah` -> dialihkan ke `/masuk`.
  - Tamu memanggil `GET /api/v1/pengguna` & `PATCH /api/v1/item/9001` -> `401`.
  - `PENGGUNA` memanggil `GET /api/v1/pengguna` -> `403` tanpa membocorkan email pengguna lain.
  - `pengguna1` mengakses item `9002` milik `pengguna2` (`GET`, `PATCH`, `DELETE`) -> `404` tanpa membocorkan judul `"Item Uji Dua"`.
  - `ADMIN` mengakses `GET /api/v1/pengguna` dan `GET /api/v1/item/9002` -> `200` (kontrol positif).
- **Cakupan Kode (`npm run test:cakupan`):** `91.25%` Lines, `83.33%` Branches, `91.66%` Functions (`11` berkas, `57` uji lulus; `lib/otorisasi.ts` & `lib/skema.ts` `100%`).
- **Audit Dependensi Produksi ([`docs/bukti/audit-modul-12.txt`](bukti/audit-modul-12.txt)):** `npm audit --omit=dev --audit-level=high` -> `found 0 vulnerabilities` (kode keluar `0`), didukung pembaruan berkala via [`.github/dependabot.yml`](../.github/dependabot.yml).


