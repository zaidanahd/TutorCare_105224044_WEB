# Dokumen Teknis Modul 10 — Autentikasi dan Otorisasi

**Nama / NIM** : Ahmad Zaidan / 105224044  
**Program Studi** : Ilmu Komputer, Fakultas Sains dan Ilmu Komputer, Universitas Pertamina  
**Mata Kuliah** : Praktikum Pengembangan Aplikasi Web (052356) — Modul 10  
**Repositori** : [https://github.com/zaidanahd/TutorCare_105224044_WEB](https://github.com/zaidanahd/TutorCare_105224044_WEB)  
**Branch Kerja** : `praktikum/modul-10`  
**Versi Better Auth** : `better-auth@1.7.30` *(diverifikasi dengan `npm ls better-auth` dan dicatat di [`README.md`](../../README.md))*

---

## 1. Rancangan Autentikasi

1. **Konfigurasi Inti & Route Handler:**
   - Konfigurasi Better Auth didefinisikan pada [`lib/auth.ts`](../../lib/auth.ts) dengan adaptor basis data PostgreSQL melalui `prismaAdapter(prisma, { provider: "postgresql" })`.
   - Metode autentikasi diaktifkan melalui `emailAndPassword` (`enabled: true`, `minPasswordLength: 8`, `maxPasswordLength: 128`).
   - Plugin `nextCookies()` dipasang sebagai elemen terakhir di array `plugins` agar Better Auth dapat menyetel cookie sesi secara otomatis dari Server Action.
   - Seluruh endpoint HTTP autentikasi Better Auth (`/api/auth/sign-up/email`, `/api/auth/sign-in/email`, `/api/auth/sign-out`, `/api/auth/get-session`) dilayani oleh [`app/api/auth/[...all]/route.ts`](../../app/api/auth/%5B...all%5D/route.ts) yang mengekspor `GET` dan `POST` dari `toNextJsHandler(auth)`.
2. **Sesi Database 7 Hari & Penyimpanan Kata Sandi:**
   - Sesi disimpan pada model `Session` di PostgreSQL ([`prisma/schema.prisma`](../../prisma/schema.prisma)), bukan sekadar token statis tanpa status, dengan masa berlaku bawaan **7 hari** (`Max-Age=604800` detik) yang dikirim ke peramban lewat cookie `better-auth.session_token` bertanda **`HttpOnly; SameSite=Lax; Path=/`**.
   - Kata sandi pengguna di-hash secara bawaan oleh Better Auth menggunakan algoritma **`scrypt`** dan disimpan pada tabel `Account` (`password`). Validasi panjang kata sandi `8–128` karakter diterapkan baik pada konfigurasi `betterAuth` maupun skema Zod (`SkemaDaftar`) di [`app/(auth)/actions.ts`](../../app/(auth)/actions.ts).
3. **Alur Masuk, Daftar, Keluar, dan Pesan Netral:**
   - Server Actions `daftar`, `masuk`, dan `keluar` pada [`app/(auth)/actions.ts`](../../app/(auth)/actions.ts) memvalidasi masukan dengan Zod (`SkemaDaftar` dan `SkemaMasuk = SkemaDaftar.pick({ email: true, password: true })`).
   - Saat login gagal—baik karena validasi input gagal maupun karena `isAPIError` dari `auth.api.signInEmail`—server selalu mengembalikan pesan netral **`"Email atau kata sandi salah."`** untuk mencegah enumerasi akun (*account enumeration*).
   - Pemanggilan `redirect("/dasbor")` dan `redirect("/masuk")` diletakkan di luar blok `try...catch` agar error internal redirect Next.js tidak tertangkap oleh `catch`.
4. **Proteksi Kolom `role` (`input: false`) & Pembuatan Akun `ADMIN`:**
   - Pada [`lib/auth.ts`](../../lib/auth.ts), field tambahan `user.additionalFields.role` bertipe `["PENGGUNA", "ADMIN"]` memiliki `defaultValue: "PENGGUNA"`, `required: false`, dan **`input: false`**. Pengaturan `input: false` membuat Better Auth mengabaikan field `role` yang dikirim klien pada body pendaftaran, sementara skema Zod `SkemaDaftar` pada Server Action juga otomatis membuang kunci ekstra yang tidak terdaftar.
   - Karena peran `ADMIN` tidak dapat dipilih saat registrasi publik, penetapan `ADMIN` dilakukan secara eksplisit oleh operator basis data melalui skrip [`prisma/jadikan-admin.ts`](../../prisma/jadikan-admin.ts):
     ```bash
     npx tsx prisma/jadikan-admin.ts admin@contoh.test
     ```
5. **Kerahasiaan Environment Variable:**
   - `BETTER_AUTH_SECRET` (dibangkitkan dengan `openssl rand -base64 32`) dan `BETTER_AUTH_URL="http://localhost:3000"` disimpan hanya di `.env` (diabaikan Git oleh pola `.env*` pada `.gitignore`), sedangkan [`.env.example`](../../.env.example) hanya berisi kunci kosong `BETTER_AUTH_SECRET=` dan `BETTER_AUTH_URL=`.

---

## 2. Matriks Akses

Tabel matriks akses di bawah ini identik dengan dokumentasi kebijakan pada [`docs/keamanan.md`](../keamanan.md) dan diimplementasikan sebagai sumber kebenaran di [`lib/otorisasi.ts`](../../lib/otorisasi.ts) dengan prinsip **deny-by-default**.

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

- **Aturan Kepemilikan (`pemilikId`):**
  Model `Item` di [`prisma/schema.prisma`](../../prisma/schema.prisma) memiliki kolom opsional `pemilikId String?` dengan relasi `pemilik User? @relation(fields: [pemilikId], references: [id], onDelete: Cascade)` serta indeks `@@index([pemilikId])`.
  Fungsi `cakupanItem(p)` pada [`lib/otorisasi.ts`](../../lib/otorisasi.ts) mengembalikan `{}` bila `boleh(p, "item:kelola-semua")` bernilai `true` (`ADMIN`), dan `{ pemilikId: p.id }` untuk peran lainnya.
- **Kode Status Penolakan:**
  - `401 Unauthorized`: sesi belum ada atau tidak valid.
  - `403 Forbidden`: sesi sah, tetapi peran pengguna tidak memiliki izin pada matriks `IZIN`.
  - `404 Not Found`: data dengan `id` tersebut tidak ada atau bukan milik pengguna yang sedang masuk.

---

## 3. Penegakan di Server

Seluruh halaman privat, Server Action, dan Route Handler tidak mengandalkan pemeriksaan klien maupun `proxy.ts` semata, melainkan menegakkan pemeriksaan sesi, izin, dan kepemilikan langsung di server melalui [`lib/dal.ts`](../../lib/dal.ts) (`import "server-only"`) dan [`lib/layanan/item.ts`](../../lib/layanan/item.ts) (`import "server-only"`).

| Komponen / Endpoint | Berkas | Lapisan Sesi | Lapisan Izin | Lapisan Kepemilikan / DTO |
| --- | --- | --- | --- | --- |
| Halaman `/dasbor` | [`app/dasbor/page.tsx`](../../app/dasbor/page.tsx) | `proxy.ts` (optimistik) + `sesiWajib()` di `<Suspense>` | Sesi wajib | `daftarItemMilik(p)` memakai `cakupanItem(p)` |
| Halaman `/katalog/tambah` | [`app/katalog/tambah/page.tsx`](../../app/katalog/tambah/page.tsx) | `sesiWajib()` di `<Suspense>` | Sesi wajib | Form mengarah ke Server Action `buatItem` |
| Halaman `/katalog`, `/katalog/[id]` | [`app/katalog/page.tsx`](../../app/katalog/page.tsx), [`app/katalog/[id]/page.tsx`](../../app/katalog/%5Bid%5D/page.tsx) | Publik *(tanpa sesi)* | `item:baca-publik` | Data publik bersama (`daftarItemPublik()`) |
| Halaman `/masuk`, `/daftar` | [`app/(auth)/masuk/page.tsx`](../../app/(auth)/masuk/page.tsx), [`app/(auth)/daftar/page.tsx`](../../app/(auth)/daftar/page.tsx) | Publik | — | Mengalir ke `masuk` / `daftar` |
| Server Action `buatItem` | [`app/dasbor/actions.ts`](../../app/dasbor/actions.ts) | `ambilSesi()` | `boleh(p, "item:buat")` | Validasi Zod `skemaItem` tanpa `pemilikId`; `buatItemMilik(p, data)` memaksa `pemilikId: p.id` |
| Server Action `hapusItem` | [`app/dasbor/actions.ts`](../../app/dasbor/actions.ts) | `ambilSesi()` | Kepemilikan / `ADMIN` | Validasi `skemaId`; `hapusItemMilik(p, id)` memakai `deleteMany({ where: { id, ...cakupanItem(p) } })` |
| `GET/PATCH/DELETE /api/v1/item/[id]` | [`app/api/v1/item/[id]/route.ts`](../../app/api/v1/item/%5Bid%5D/route.ts) | `ambilSesi()` → `401` | Kepemilikan / `ADMIN` | `bacaId` (`400`) + `cakupanItem(p)` / `hapusItemMilik(p, id)` → `404` bila bukan milik; `204` saat hapus sukses |
| `GET /api/v1/pengguna` | [`app/api/v1/pengguna/route.ts`](../../app/api/v1/pengguna/route.ts) | `ambilSesi()` → `401` | `boleh(p, "pengguna:lihat")` → `403` | DTO minimal `{ id, name, email, role }` |
| `/api/auth/[...all]` | [`app/api/auth/[...all]/route.ts`](../../app/api/auth/%5B...all%5D/route.ts) | Better Auth handler | `input: false` pada `role` | Mengelola sign-up, sign-in, sign-out, dan session |
| `GET/POST /api/v1/item`, `/ulasan`, `/cuaca` | [`app/api/v1/item/route.ts`](../../app/api/v1/item/route.ts), [`ulasan/route.ts`](../../app/api/v1/item/%5Bid%5D/ulasan/route.ts), [`cuaca/route.ts`](../../app/api/v1/cuaca/route.ts) | Publik *(Modul 8–9)* | — | Validasi Zod + RFC 9457 Problem Details |

### Peran Optimistik `proxy.ts` dan Pengujian Cookie Palsu

* [`proxy.ts`](../../proxy.ts) hanya memeriksa keberadaan cookie sesi melalui `getSessionCookie(request)` pada matcher `["/dasbor/:path*", "/admin/:path*"]` (tidak mencakup `/masuk`, `/daftar`, maupun `/api/auth`). Pemeriksaan ini **tidak** memvalidasi tanda tangan maupun status sesi di database, sehingga hanya berfungsi untuk pengalihan cepat demi kenyamanan UX (sejalan dengan pelajaran keamanan celah middleware seperti CVE-2025-29927).
* **Hasil Pengujian Nyata `GET /dasbor` dengan Cookie Palsu (`Cookie: better-auth.session_token=palsu`):**
  1. Permintaan tanpa cookie sama sekali langsung dialihkan oleh `proxy.ts` dengan **`HTTP/1.1 307 Temporary Redirect`** ke `location: /masuk`.
  2. Permintaan dengan cookie palsu `better-auth.session_token=palsu` lolos dari `proxy.ts` (karena cookie ada), tetapi begitu `<DaftarMilik />` di dalam `<Suspense>` memanggil `sesiWajib()` → `ambilSesi()` → `auth.api.getSession()`, sesi database tidak ditemukan (`null`), sehingga server memancarkan instruksi pengalihan **`NEXT_REDIRECT;replace;/masuk`** tanpa pernah memanggil `daftarItemMilik()` ataupun membocorkan data item sama sekali (`Contains Belum ada item: False`, `Contains Panel surya: False`).

---

## 4. Bukti Uji Akses Tidak Sah

### A. Matriks Skenario Uji

| No | Jenis Uji | Target | Skenario | Hasil Harapan | Hasil Aktual |
| --- | --- | --- | --- | --- | --- |
| 1 | Vitest API | `DELETE /api/v1/item/[id]` | Tanpa sesi (`null`) | `401` | Lulus (`401`) |
| 2 | Vitest API | `DELETE /api/v1/item/[id]` | Pengguna lain `B` (IDOR) | `404` | Lulus (`404`) |
| 3 | Vitest API | `DELETE /api/v1/item/[id]` | Pemilik `A` | `204` | Lulus (`204`) |
| 4 | Vitest API | `DELETE /api/v1/item/[id]` | `ADMIN` | `204` | Lulus (`204`) |
| 5 | Vitest API | `GET /api/v1/pengguna` | Tanpa sesi (`null`) | `401` | Lulus (`401`) |
| 6 | Vitest API | `GET /api/v1/pengguna` | `PENGGUNA A` | `403` | Lulus (`403`) |
| 7 | Vitest API | `GET /api/v1/pengguna` | `ADMIN` | `200` (`3` pengguna) | Lulus (`200`) |
| 8 | Vitest Action | `hapusItem` | Tanpa sesi (`null`) | `"Anda harus masuk terlebih dahulu."`, sisa `1` | Lulus |
| 9 | Vitest Action | `hapusItem` | Pengguna lain `B` (IDOR) | `"Item tidak ditemukan."`, sisa `1` | Lulus |
| 10 | Vitest Action | `hapusItem` | Pemilik `A` | `undefined`, sisa `0` | Lulus |
| 11 | HTTP `curl -i` | `GET /api/v1/pengguna` | Tanpa cookie / `PENGGUNA` / `ADMIN` | `401` / `403` / `200` | Lulus (`401` / `403` / `200`) |
| 12 | HTTP `curl -i` | `POST /api/auth/sign-up/email` | Payload JSON dengan `"role":"ADMIN"` | Disimpan sebagai `"PENGGUNA"` | Lulus (`"role":"PENGGUNA"`) |

### B. Keluaran `npx vitest run` (10 Pengujian Baru & Seluruh Suite)

Cuplikan keluaran nyata `npx vitest run tests/api/aksesitem.test.ts tests/aksi/hapus-item.test.ts`:
```text
 ✓ tests/api/aksesitem.test.ts > matriks akses DELETE /api/v1/item/[id] > tanpa sesi -> 401
 ✓ tests/api/aksesitem.test.ts > matriks akses DELETE /api/v1/item/[id] > pengguna lain B (IDOR) -> 404
 ✓ tests/api/aksesitem.test.ts > matriks akses DELETE /api/v1/item/[id] > pemilik A -> 204
 ✓ tests/api/aksesitem.test.ts > matriks akses DELETE /api/v1/item/[id] > ADMIN -> 204
 ✓ tests/api/aksesitem.test.ts > matriks akses GET /api/v1/pengguna > tanpa sesi -> 401
 ✓ tests/api/aksesitem.test.ts > matriks akses GET /api/v1/pengguna > PENGGUNA A -> 403
 ✓ tests/api/aksesitem.test.ts > matriks akses GET /api/v1/pengguna > ADMIN -> 200
 ✓ tests/aksi/hapus-item.test.ts > Server Action hapusItem > tanpa sesi
 ✓ tests/aksi/hapus-item.test.ts > Server Action hapusItem > pengguna lain B (IDOR)
 ✓ tests/aksi/hapus-item.test.ts > Server Action hapusItem > pemilik A

 Test Files  2 passed (2)
      Tests  10 passed (10)
   Start at  13:18:53
   Duration  1.23s (tests 60%, import 34%, transform 5%, worker 1%)
```
*(Saat dijalankan lengkap dengan `npx vitest run` untuk seluruh proyek, total **6 berkas uji / 33 pengujian lulus**; `npx tsc --noEmit` dan `npm run lint` juga lulus dengan **0 error**).*

### C. Keluaran Uji Regresi IDOR (Filter Kepemilikan Dilepas Sementara)

Ketika `cakupanItem` pada [`lib/otorisasi.ts`](../../lib/otorisasi.ts) diubah sementara menjadi `return {};`, eksekusi `npx vitest run` langsung menangkap celah IDOR pada 3 pengujian (arsip lengkap di [`docs/praktikum/bukti-modul-10-regresi.txt`](bukti-modul-10-regresi.txt)):
```text
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  tests/aksi/hapus-item.test.ts > Server Action hapusItem > pengguna lain B (IDOR)
AssertionError: expected undefined to be 'Item tidak ditemukan.' // Object.is equality
- Expected:
"Item tidak ditemukan."
+ Received:
undefined
 ❯ tests/aksi/hapus-item.test.ts:39:27

 FAIL  tests/api/aksesitem.test.ts > matriks akses DELETE /api/v1/item/[id] > pengguna lain B (IDOR)
AssertionError: expected 204 to be 404 // Object.is equality
- Expected
+ Received
- 404
+ 204
 ❯ tests/api/aksesitem.test.ts:40:24

 FAIL  tests/api/item-id.test.ts > /api/v1/item/{id} dan /ulasan > mengembalikan 404 bila pengguna biasa mengakses item bukan miliknya
AssertionError: expected 200 to be 404 // Object.is equality
- Expected
+ Received
- 404
+ 200
 ❯ tests/api/item-id.test.ts:58:50

 Test Files  3 failed | 3 passed (6)
      Tests  3 failed | 30 passed (33)
```
*(Setelah `cakupanItem` dikembalikan ke `boleh(p, "item:kelola-semua") ? {} : { pemilikId: p.id }`, seluruh `6 berkas / 33 tests` kembali lulus).*

### D. Keluaran Nyata `curl -i` untuk `GET /api/v1/pengguna`

Disalin dari [`docs/praktikum/bukti-modul-10-pengguna.txt`](bukti-modul-10-pengguna.txt) (tanpa nilai cookie/token rahasia):
```http
=== 1. curl -i http://localhost:3000/api/v1/pengguna (Tanpa cookie -> 401) ===
HTTP/1.1 401 Unauthorized
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sun, 13 Dec 2026 06:06:50 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unauthorized","status":401,"detail":"Autentikasi diperlukan."}

=== 2. curl -i -b cookies-pengguna.txt http://localhost:3000/api/v1/pengguna (PENGGUNA -> 403) ===
HTTP/1.1 403 Forbidden
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Sun, 13 Dec 2026 06:06:50 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Forbidden","status":403,"detail":"Anda tidak memiliki izin untuk melihat daftar pengguna."}

=== 3. curl -i -b cookies-admin.txt http://localhost:3000/api/v1/pengguna (ADMIN -> 200) ===
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
Date: Sun, 13 Dec 2026 06:06:50 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"data":[{"id":"DdBLfCTEfGNMxb7Ihy3pPkEnzRfH52ns","name":"Pengguna A","email":"a@contoh.test","role":"PENGGUNA"},{"id":"DYsaTUpSOHGhmiJ9HRgvcuPL8MYBUkhc","name":"Pengguna B","email":"b@contoh.test","role":"PENGGUNA"},{"id":"pjJvTKfz2EzR3diciFBcELfLfXag8xpI","name":"Admin Utama","email":"admin@contoh.test","role":"ADMIN"},{"id":"Ru8az9BJI1z03TewMuOKbH5c5Y240j7t","name":"Penyusup","email":"penyusup@contoh.test","role":"PENGGUNA"}]}
```

### E. Keluaran Nyata Uji Injeksi `role="ADMIN"` saat Pendaftaran

Mengirim body `{"name":"Uji Injeksi","email":"injeksi-uji@contoh.test","password":"password-uji-123","role":"ADMIN"}` ke `POST http://localhost:3000/api/auth/sign-up/email` (cookie & token disensor menjadi `<REDACTED>`):
```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/json
set-cookie: better-auth.session_token=<REDACTED>; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax
Date: Sun, 13 Dec 2026 06:23:10 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"token":"<REDACTED>","user":{"name":"Uji Injeksi","email":"injeksi-uji@contoh.test","emailVerified":false,"image":null,"createdAt":"2026-12-13T06:23:10.495Z","updatedAt":"2026-12-13T06:23:10.495Z","role":"PENGGUNA","id":"yBy3sRQfPPIFC9EdySnMDOGpCbCXmUuy"}}
```
Atribut `"role"` tetap tersimpan sebagai **`"PENGGUNA"`** berkat konfigurasi `input: false` pada `user.additionalFields.role`.

---

## 5. Keputusan Teknis

1. **Pemilihan Better Auth 1.x (`1.7.30`) dibanding Auth.js v5:**
   - **Dukungan `emailAndPassword` dan Sesi Database Terintegrasi:** Better Auth menyediakan alur masuk email + kata sandi (termasuk hashing `scrypt`, cookie `HttpOnly`, dan sesi PostgreSQL melalui `prismaAdapter`) serta plugin `nextCookies()` secara bawaan tanpa perlu merakit adapter Credentials + callback JWT secara manual seperti pada Auth.js v5.
   - **Proteksi Field Peran Bawaan (`input: false`) & Tipe TypeScript Ketat:** Kolom tambahan seperti `role` dapat dideklarasikan langsung melalui `user.additionalFields` dengan `input: false` sehingga aman dari mass-assignment di endpoint registrasi dan menghasilkan tipe TypeScript yang sinkron pada `auth.api.getSession()`.
2. **Pemilihan Status `404 Not Found` dibanding `403 Forbidden` untuk Akses Objek Milik Pengguna Lain:**
   - Mengembalikan `403 Forbidden` saat `PENGGUNA B` meminta atau menghapus `item` milik `PENGGUNA A` secara tidak langsung memberi tahu penyerang bahwa ID tersebut **memang ada** di basis data (*existence oracle* / *ID enumeration*).
   - Mengembalikan `404 Not Found` melalui kueri terfilter `{ id, ...cakupanItem(p) }` menyamakan respons antara ID yang tidak ada dan ID milik orang lain, sehingga informasi keberadaan data pribadi pihak lain tetap terlindungi. Sementara itu, `403 Forbidden` tetap digunakan untuk penolakan tingkat peran global pada endpoint non-objek seperti `GET /api/v1/pengguna`.

---

## 6. Kendala dan Penyelesaian

1. **Benturan `import "server-only"` saat Eksekusi CLI & Pengujian Vitest:**
   - *Kendala:* `npx auth@latest generate` dan pemanggilan Route Handler / Server Action langsung dari Vitest (`environment: "node"`) gagal jika modul mengimpor `server-only` atau `next/cache` (`headers()` / `revalidateTag()`) di luar runtime server Next.js.
   - *Penyelesaian:* Impor `server-only` di [`lib/prisma.ts`](../../lib/prisma.ts) dilepas sementara saat menjalankan generator Better Auth lalu dikembalikan, sedangkan pada seluruh berkas uji Vitest ditambahkan mock `vi.mock("server-only", () => ({}))`, `vi.mock("next/cache", ...)`, dan `vi.mock("@/lib/dal", ...)`.
2. **Isolasi Basis Data Uji Antar Berkas Pengujian:**
   - *Kendala:* Beberapa berkas uji API (`item.test.ts`, `item-id.test.ts`, `aksesitem.test.ts`, `hapus-item.test.ts`) membersihkan tabel yang sama di `beforeEach`. Bila dijalankan paralel, pengujian dapat saling menghapus data milik pengujian lain.
   - *Penyelesaian:* Mengatur `fileParallelism: false` pada [`vitest.config.mts`](../../vitest.config.mts) agar berkas uji berjalan bergantian secara deterministik.
3. **Konsistensi Jalur Rute API Proyek (`item` vs `items`):**
   - *Kendala:* Modul 8–9 pada proyek ini menamakan endpoint REST secara singular di `app/api/v1/item/[id]/route.ts`, bukan `items/[id]`.
   - *Penyelesaian:* Perlindungan autentikasi, otorisasi, dan cakupan kepemilikan diterapkan langsung pada [`app/api/v1/item/[id]/route.ts`](../../app/api/v1/item/%5Bid%5D/route.ts) agar seluruh klien dan uji regresi Modul 8–9 tetap konsisten.

---

## 7. Catatan Pemanfaatan AI

- **Alat yang Digunakan:** Antigravity AI Coding Assistant.
- **Bagian yang Dibantu:**
  - *Checkpoint 1–2:* Setup Better Auth `1.7.30`, migrasi Prisma `authdan-pemilik`, Server Actions autentikasi + komponen form `/masuk` & `/daftar`, skrip `prisma/jadikan-admin.ts`, dan uji injeksi role.
  - *Checkpoint 3:* Penyusunan matriks `lib/otorisasi.ts`, `lib/dal.ts` (`ambilSesi`, `sesiWajib`), `proxy.ts`, perluasan `lib/layanan/item.ts`, dan halaman terproteksi `app/dasbor/page.tsx`.
  - *Checkpoint 4:* Perlindungan Server Actions (`app/dasbor/actions.ts`), komponen `FormHapusItem`, pembaruan `FormItem` + `/katalog/tambah`, perlindungan `app/api/v1/item/[id]/route.ts`, serta pembuatan endpoint `GET /api/v1/pengguna`.
  - *Checkpoint 5 & Dokumentasi:* Penyusunan `tests/datauji.ts`, `tests/api/aksesitem.test.ts`, `tests/aksi/hapus-item.test.ts`, simulasi regresi IDOR, `docs/keamanan.md`, dan dokumen teknis `docs/praktikum/modul-10.md`.
- **Cara Memverifikasi:**
  1. Memeriksa versi paket (`npm ls better-auth`) dan memastikan `.env` tidak pernah ikut tercatat oleh Git (`git status`).
  2. Menjalankan `npx tsc --noEmit`, `npm run lint`, dan `npx vitest run` (`6` berkas / `33` pengujian lulus, termasuk `10` uji baru Modul 10).
  3. Melakukan uji regresi IDOR dengan mengosongkan `cakupanItem` sementara dan memastikan pengujian otomatis gagal (`expected 204 to be 404`).
  4. Menguji langsung server dev lokal memakai `curl.exe -i` untuk `GET /dasbor` (tanpa cookie `307`, cookie palsu `NEXT_REDIRECT`), `GET /api/v1/pengguna` (`401`, `403`, `200`), `DELETE /api/v1/item/1` (`401`, `404`), serta `POST /api/auth/sign-up/email` dengan `"role": "ADMIN"`.
