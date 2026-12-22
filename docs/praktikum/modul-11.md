# Dokumen Teknis Modul 11 — Laboratorium Keamanan Aplikasi Web

**Nama / NIM** : Ahmad Zaidan / 105224044  
**Program Studi** : Ilmu Komputer, Fakultas Sains dan Ilmu Komputer, Universitas Pertamina  
**Mata Kuliah** : Praktikum Pengembangan Aplikasi Web (052356) — Modul 11 / Pekan 12  
**Repositori** : [https://github.com/zaidanahd/TutorCare_105224044_WEB](https://github.com/zaidanahd/TutorCare_105224044_WEB)  
**Branch Kerja** : `praktikum/modul-11`

---

## 1. Pernyataan Batas Etis dan Lingkungan Uji

### A. Pernyataan Batas Etis Pengujian
Selama pelaksanaan praktikum Laboratorium Keamanan Aplikasi Web (Modul 11), saya mematuhi seluruh batas etis berikut:
1. **Target Pengujian:** Pengujian keamanan hanya dilakukan pada produk aplikasi milik sendiri (**TutorCare / `tutorship-nextjs`**), bukan produk rekan mahasiswa lain, situs kampus, layanan yang di-*deploy* pihak lain, maupun layanan publik mana pun.
2. **Lingkungan Pengujian:** Seluruh pengujian dijalankan pada lingkungan lokal yang dikendalikan sendiri (`http://localhost:3000` dengan basis data PostgreSQL lokal). Kode rentan sementara (`// LAB, RENTAN`) hanya dipakai untuk reproduksi dan telah dihapus bersih sebelum proses pengumpulan.
3. **Data Pengujian:** Seluruh akun dan data uji menggunakan data sintetis berdomain cadangan `contoh.test` tanpa kredensial asli atau data pribadi pengguna nyata, serta folder `.lab/` diabaikan oleh `.gitignore`.
4. **Responsible Disclosure:** Apabila menemukan potensi celah pada repositori rekan mahasiswa saat membaca kodenya, saya tidak akan mengujinya melainkan melaporkannya secara pribadi kepada pemilik repositori atau asisten/dosen praktikum.

### B. Lingkungan Uji & Data Sintetis
- **Node.js (`node -v`):** `v26.7.0`
- **Next.js (`next`):** `16.5.1` *(memenuhi syarat minimal `16.3.8`)*
- **Better Auth (`better-auth`):** `1.7.30`
- **Prisma Client (`@prisma/client`):** `7.10.1`
- **Akun Sintetis (didaftarkan via `POST /api/auth/sign-up/email`):**
  - `ani@contoh.test` (`id`: `Zg9ksPzTlsFYq3V7LjAq8TNMJB8sD1Cl`, peran: `PENGGUNA`)
  - `budi@contoh.test` (`id`: `QqHd2gtv1Bzqj8IOQpa6uFup5IXZiVWC`, peran: `PENGGUNA`)
  - `admin@contoh.test` (`id`: `3kqytwRj4uaIOlr8wGk2WPibc7D7Jrh0`, peran: `ADMIN` via `prisma/jadikan-admin.ts`)
- **Item Milik Ani:**
  - `id = 9` (`"Modul Lab Keamanan Ani (Tersedia)"`, `tersedia: true`)
  - `id = 10` (`"Catatan Privat Ani (Tidak Tersedia)"`, `tersedia: false`)

---

## 2. Matriks Akses dan Uji Akses Tidak Sah

### A. Matriks Akses (Diperbarui dari Modul 10)

| Izin (`resource:aksi`) | Rute / Server Action | Tamu | `PENGGUNA` | `ADMIN` | Aturan Kepemilikan |
| --- | --- | :---: | :---: | :---: | --- |
| `item:baca-publik` | `GET /katalog`, `/katalog/[id]`, `/api/v1/item` | Ya | Ya | Ya | Data katalog publik bersama |
| `item:baca-milik` | `GET /dasbor`, `GET /api/v1/item/[id]` | `401` / `/masuk` | Ya *(milik sendiri)* | Ya *(semua)* | `cakupanItem(p)` (`pemilikId: p.id` atau `{}`) |
| `item:buat` | Server Action `buatItem` (`app/dasbor/actions.ts`), `/katalog/tambah` | `401` | Ya | Ya | `pemilikId` selalu diisi dari sesi `p.id` |
| `item:ubah-milik` | `PATCH /api/v1/item/[id]` *(jalur singular proyek)* | `401` | Ya *(milik sendiri)* | Ya *(semua)* | `updateMany` dengan `where: { id, ...cakupan }` → `404` bila `count === 0` |
| `item:hapus-milik` | `DELETE /api/v1/item/[id]`, Server Action `hapusItem` | `401` | Ya *(milik sendiri)* | Ya *(semua)* | `deleteMany` dengan `{ id, ...cakupanItem(p) }` → `404` bila `count === 0` |
| `pengguna:lihat` | `GET /api/v1/pengguna` | `401` | `403` | Ya | DTO minimal `{ id, name, email, role }` |

**Keputusan Teknis (A01):**  
Method `PATCH` pada [`app/api/v1/item/[id]/route.ts`](../../app/api/v1/item/%5Bid%5D/route.ts) menggunakan `prisma.item.updateMany({ where: { id: id.data, ...cakupan }, data: data.data })` karena `updateMany` mendukung filter komposit selain kunci unik (`pemilikId`) dan mengembalikan jumlah baris terdampak (`count`). Apabila `count === 0`, server menjawab **`404 Not Found`** (bukan `403 Forbidden`) sehingga pihak ketiga tidak dapat menebak keberadaan ID item milik pengguna lain (*existence oracle*). Masukan divalidasi dengan `z.coerce.number().int().positive()` dan `z.strictObject(...).partial().refine(...)` (`422` jika gagal).

### B. Hasil Uji `PATCH` Budi terhadap Item Ani (`id = 9`)
*(Catatan: proyek ini menggunakan jalur endpoint singular `/api/v1/item/[id]` sesuai desain Modul 8–10).*

**1. Bukti Sebelum Mitigasi — [`docs/bukti/a01-sebelum.txt`](../bukti/a01-sebelum.txt) (status `200 OK` saat filter kepemilikan dilepas sementara):**
```http
HTTP/1.1 200 OK
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
content-type: application/json
Date: Tue, 22 Dec 2026 01:27:07 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"id":9,"judul":"Diubah oleh Budi","kategori":"kampus","deskripsi":"Item publik milik Ani untuk uji A01/A05.","tersedia":true,"gambar":null,"dibuatPada":"2026-12-22T08:24:24.912Z","pemilikId":"Zg9ksPzTlsFYq3V7LjAq8TNMJB8sD1Cl"}
```

**2. Bukti Sesudah Mitigasi — [`docs/bukti/a01-sesudah.txt`](../bukti/a01-sesudah.txt) (status `404 Not Found`):**
```http
HTTP/1.1 404 Not Found
Vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch, Accept-Encoding
content-type: application/problem+json
Date: Tue, 22 Dec 2026 01:29:20 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Not Found","status":404,"detail":"Item 9 tidak ditemukan."}
```
- **Akses Sah Pemilik (`ani@contoh.test`) & `ADMIN` (`admin@contoh.test`):** Keduanya tetap mendapatkan **`200 OK`** saat melakukan `PATCH` pada item `id = 9` (`{"id":9,"judul":"Judul Sah Ani"}` dan `{"id":9,"judul":"Diperbarui oleh Admin"}`).

### C. Keluaran `npx vitest run tests/api/item-idor.test.ts`
```text
stderr | tests/api/item-idor.test.ts > PATCH /api/v1/item/[id] — otorisasi & IDOR > pengguna biasa (Budi) mengubah item milik Ani menghasilkan 404 dengan filter pemilikId
{"waktu":"2026-12-22T01:29:11.388Z","jenis":"akses_ditolak","userId":"u-budi","itemId":9,"rute":"PATCH /api/v1/items/[id]"}

 ✓ tests/api/item-idor.test.ts (3 tests) 61ms

 Test Files  1 passed (1)
      Tests  3 passed (3)
```
*(Seluruh rangkaian proyek lewat `npx vitest run` juga lulus: **7 Test Files passed, 36 Tests passed**).*

---

## 3. Analisis dan Mitigasi Injection (A05)

### A. SQL Injection (`cariItem` & `GET /api/v1/item?q=`)
1. **Kode Rentan Sementara (`lib/layanan/item.ts`):**
   ```ts
   // LAB, RENTAN: masukan disambung ke teks SQL
   export async function cariItem(q: string) {
     return prisma.$queryRawUnsafe(
       `SELECT id, judul, kategori, tersedia FROM "Item" WHERE tersedia = true AND judul ILIKE '%${q}%'`,
     );
   }
   ```
2. **Payload:** `curl -s -G --data-urlencode "q=%' OR 1=1-- " http://localhost:3000/api/v1/item`
3. **Bukti Sebelum — [`docs/bukti/a05-sqlsebelum.txt`](../bukti/a05-sqlsebelum.txt):**  
   Payload menutup tanda kutip tunggal dan menambahkan `OR 1=1-- `, sehingga seluruh baris termasuk item tidak tersedia (`tersedia: false`, seperti `id: 3` dan `id: 10`) ikut bocor:
   ```json
   [{"id":2,"judul":"Modul Praktikum Next.js","kategori":"kampus","tersedia":true},{"id":3,"judul":"Pengelolaan Sampah Mandiri","kategori":"lingkungan","tersedia":false},{"id":4,"judul":"Laboratorium Komputasi Awan","kategori":"kampus","tersedia":true},{"id":5,"judul":"Turbin Angin Mikro Kampus","kategori":"energi","tersedia":true},{"id":6,"judul":"Konservasi Air Hujan Gedung","kategori":"lingkungan","tersedia":true},{"id":1,"judul":"Panel surya atap","kategori":"energi","tersedia":true},{"id":10,"judul":"Catatan Privat Ani (Tidak Tersedia)","kategori":"energi","tersedia":false},{"id":9,"judul":"Modul Lab Keamanan Ani (Tersedia)","kategori":"kampus","tersedia":true}]
   ```
4. **Kode Perbaikan ([`lib/layanan/item.ts`](../../lib/layanan/item.ts) & [`app/api/v1/item/route.ts`](../../app/api/v1/item/route.ts)):**
   ```ts
   // AMAN: query builder selalu mengirim nilai sebagai parameter
   export async function cariItem(q: string) {
     return prisma.item.findMany({
       where: {
         tersedia: true,
         judul: { contains: q, mode: "insensitive" },
       },
       select: { id: true, judul: true, kategori: true, tersedia: true },
       take: 50,
     });
   }
   ```
   Parameter `q` juga divalidasi di handler memakai Zod `z.string().trim().max(50)`.
5. **Bukti Sesudah — [`docs/bukti/a05-sql-sesudah.txt`](../bukti/a05-sql-sesudah.txt):**
   ```json
   []
   ```
   *(Payload dicari sebagai teks biasa sehingga mengembalikan larik kosong `[]`, sedangkan pencarian valid `q=panel` tetap mengembalikan item yang sesuai).*

### B. Stored XSS (`app/katalog/[id]/page.tsx`)
- **Reproduksi (Sebelum Mitigasi):**  
  Ketika deskripsi item `id = 9` diisi payload `<img src=x onerror="alert('XSS ' + document.domain)">` dan dirender sementara via `dangerouslySetInnerHTML`, peramban menyisipkan elemen `<img src="x">` ke DOM dan mengeksekusi dialog `alert` bertuliskan **`"XSS localhost"`**:

  ![Bukti Stored XSS sebelum mitigasi](../bukti/a05-xss-sebelum.png)

- **Mitigasi & Bukti Sesudah ([`app/katalog/[id]/page.tsx`](../../app/katalog/%5Bid%5D/page.tsx)):**  
  `dangerouslySetInnerHTML` dihapus dan diganti rendering teks standar React (`<p className="mt-2 whitespace-pre-line leading-relaxed text-slate-700 mb-6">{item.deskripsi}</p>`). Setelah halaman dimuat ulang, tidak ada dialog `alert` maupun elemen `<img>`; payload tampil aman sebagai teks literal:

  ![Bukti Stored XSS sesudah mitigasi](../bukti/a05-xss-sesudah.png)

- **Pemeriksaan Kebersihan Kode (`git grep`):**  
  Perintah `git grep -n "dangerouslySetInnerHTML\|queryRawUnsafe\|executeRawUnsafe" -- app lib/layanan lib/dal.ts lib/auth.ts lib/otorisasi.ts lib/log-keamanan.ts components prisma tests` keluar dengan **0 temuan** di seluruh kode sumber aplikasi.

---

## 4. Konfigurasi dan Rantai Pasok (A02, A03)

### A. Security Headers & CSP (`scripts/cek-header.mjs` & `next.config.ts`)
1. **Keluaran [`docs/bukti/a02-sebelum.txt`](../bukti/a02-sebelum.txt) (`exit code 1`):**
   ```text
   HILANG content-security-policy
   HILANG x-content-type-options
   HILANG referrer-policy
   HILANG permissions-policy
   BOCOR  x-powered-by: Next.js
   ```
2. **Keluaran [`docs/bukti/a02-sesudah.txt`](../bukti/a02-sesudah.txt) (`exit code 0`):**
   ```text
   OK     content-security-policy
   OK     x-content-type-options
   OK     referrer-policy
   OK     permissions-policy
   ```
3. **Isi CSP di [`next.config.ts`](../../next.config.ts) dan Alasannya:**
   ```ts
   default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval' (dev only); style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https://images.unsplash.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
   ```
   - **Keputusan Teknis (CSP Statis dibanding Nonce):** Dipilih CSP statis di `next.config.ts` (bersama `poweredByHeader: false`) karena proyek ini mengaktifkan `cacheComponents: true` (Cache Components Next.js 16); penerapan CSP berbasis *nonce* di `proxy.ts` memaksa seluruh halaman dirender dinamis per request dan menonaktifkan prerendering statis. Opsi `'unsafe-eval'` hanya disisipkan saat `NODE_ENV === "development"` agar tool debug React tetap bekerja, dan domain `https://images.unsplash.com` ditambahkan ke `img-src` agar avatar tutor tetap termuat tanpa pelanggaran CSP. Pemeriksaan Console browser pada `/` dan `/katalog/9` memastikan **0 pelanggaran CSP** dan **0 request diblokir**.

### B. Secrets & Audit Dependensi (A03)
- **Pemeriksaan Secrets:**
  - `git ls-files | Select-String "\.env"` hanya menampilkan `.env.example` (kunci kosong).
  - `git log --all --oneline -- .env .env.local` kosong (`0` commit).
  - `Select-String "NEXT_PUBLIC_" .env` kosong (`0` kecocokan).
- **Keluaran `npm audit --omit=dev --audit-level=high`:**
  - [`docs/bukti/a03-sebelum.txt`](../bukti/a03-sebelum.txt) & [`docs/bukti/a03-sesudah.txt`](../bukti/a03-sesudah.txt): **`found 0 vulnerabilities`**.
  - `npm audit signatures`: **`audited 779 packages`**, **`779 packages have verified registry signatures`**, **`185 packages have verified attestations`**.
  - **Triase Temuan:** Next.js sudah diperbarui ke `16.5.1`, sehingga seluruh advisory kerentanan produksi tertutup (`0 vulnerabilities`).

---

## 5. Autentikasi dan Log (A07, A09)

### A. Rate Limiting Login (`lib/auth.ts`)
- **Bukti Sebelum — [`docs/bukti/a07-sebelum.txt`](../bukti/a07-sebelum.txt):**  
  Delapan percobaan password salah ke `POST /api/auth/sign-in/email` semuanya menjawab **`401`** (tanpa pembatasan), dan pesan galat untuk `budi@contoh.test` vs `tidakada@contoh.test` identik (`{"message":"Invalid email or password","code":"INVALID_EMAIL_OR_PASSWORD"}`).
- **Bukti Sesudah — [`docs/bukti/a07-sesudah.txt`](../bukti/a07-sesudah.txt):**  
  Setelah mengaktifkan `rateLimit: { enabled: true, window: 60, max: 100, customRules: { "/sign-in/email": { window: 60, max: 5 } } }` di [`lib/auth.ts`](../../lib/auth.ts), lima percobaan pertama dijawab **`401`** dan percobaan keenam sampai kedelapan dijawab **`429 Too Many Requests`** disertai header **`x-retry-after: 60`**:
  ```text
  401
  401
  401
  401
  401
  429
  429
  429
  ```
- **Keputusan Teknis:** Batas `max: 5` dalam jendela `60` detik lebih ketat daripada bawaan Better Auth (3 per 10 detik) namun tetap wajar untuk pengguna asli yang salah mengetik kata sandi beberapa kali.

### B. Log Keamanan Terstruktur ([`lib/log-keamanan.ts`](../../lib/log-keamanan.ts))
**Keluaran [`docs/bukti/a09-sesudah.txt`](../bukti/a09-sesudah.txt):**
```json
{"waktu":"2026-12-22T01:46:09.337Z","jenis":"login_gagal","email":"b***@contoh.test","rute":"/sign-in/email"}
{"waktu":"2026-12-22T01:46:12.816Z","jenis":"akses_ditolak","userId":"QqHd2gtv1Bzqj8IOQpa6uFup5IXZiVWC","itemId":9,"rute":"PATCH /api/v1/items/[id]"}
```
- **Keputusan Isi Log:** Format `JSON.stringify` menghasilkan satu baris per kejadian dan otomatis meng-escape karakter baris baru (*anti log-forging*). Hanya metadata aman yang dicatat (`waktu`, `jenis`, `userId`/`email` tersamar via `samarkanEmail`, `itemId`, `rute`), sedangkan **kata sandi, cookie sesi, token, `BETTER_AUTH_SECRET`, `DATABASE_URL`, dan alamat email lengkap** sengaja tidak dicatat.

---

## 6. Ringkasan Risiko

Tabel risiko lengkap dengan bukti sebelum dan sesudah untuk **7 risiko** (`A01`, `A05 SQL`, `A05 XSS`, `A02`, `A03`, `A07`, `A09`) terdokumentasi di [`docs/keamanan.md`](../keamanan.md#4-tabel-risiko-owasp-top-102025--bukti-mitigasi-modul-11).

**Risiko yang Belum Ditutup dan Rencana Tindak Lanjut:**
1. **CSP Statis Memuat `'unsafe-inline'`:** Inline *event handler* HTML belum diblokir di tingkat CSP jika suatu saat ada komponen yang menyisipkan HTML mentah. *Tindak lanjut:* migrasi ke CSP berbasis *nonce* di `proxy.ts` pada tahap hardening berikutnya.
2. **Penyimpanan Rate Limit In-Memory:** Hitungan percobaan login hilang saat server restart dan tidak berbagi state lintas instance. *Tindak lanjut:* pakai adapter penyimpanan Redis/database pada lingkungan produksi.
3. **Strict-Transport-Security (HSTS) & Pemeriksaan Header `Origin` (CSRF):** HSTS baru relevan setelah aplikasi dijalankan melalui HTTPS (pekan 14/16), dan validasi header `Origin` dapat ditambahkan pada Route Handler mutasi cookie.
4. **Penyelarasan Endpoint Lama Modul 5/8:** Endpoint `POST /api/v1/item` serta Server Action katalog lama (`app/katalog/actions.ts`, `app/katalog/ulasan-actions.ts`) perlu diaudit bertahap agar mewajibkan sesi dan kepemilikan seragam dengan `/dasbor`.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang Digunakan:** Antigravity AI Coding Assistant.
- **Bagian yang Dibantu:**
  - Persiapan cabang kerja `praktikum/modul-11`, pembuatan akun sintetis (`ani`, `budi`, `admin`), dan penyiapan item uji Ani.
  - Reproduksi sementara dan mitigasi **A01** (`app/api/v1/item/[id]/route.ts`, `tests/api/item-idor.test.ts`), **A05** (SQL Injection `lib/layanan/item.ts` & `app/api/v1/item/route.ts`, Stored XSS `app/katalog/[id]/page.tsx`), **A02/A03** (`scripts/cek-header.mjs`, `next.config.ts`), dan **A07/A09** (`lib/log-keamanan.ts`, `lib/auth.ts`).
  - Pembaruan tabel risiko pada [`docs/keamanan.md`](../keamanan.md) serta penyusunan dokumen teknis [`docs/praktikum/modul-11.md`](modul-11.md).
- **Cara Memverifikasi:**
  1. Menjalankan `npx tsc --noEmit`, `npm run lint`, dan `npx vitest run` (`7` berkas uji / `36` pengujian lulus, termasuk `3` uji pada `tests/api/item-idor.test.ts`).
  2. Memeriksa secara langsung isi seluruh berkas bukti di `docs/bukti/` (`a01-*`, `a02-*`, `a03-*`, `a05-*`, `a07-*`, `a09-*`), menguji `node scripts/cek-header.mjs` (`exit 0`), `npm audit --omit=dev --audit-level=high` (`0 vulnerabilities`), serta memeriksa Console browser (`0` pelanggaran CSP).
  3. Menjalankan `git grep` untuk memastikan `dangerouslySetInnerHTML`, `queryRawUnsafe`, dan `executeRawUnsafe` tidak tersisa di kode sumber aplikasi serta `.lab/` diabaikan oleh `.gitignore`.
