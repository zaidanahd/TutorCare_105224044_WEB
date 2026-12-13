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
