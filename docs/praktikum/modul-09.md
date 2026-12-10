# Dokumen Teknis Modul 9 — Konsumsi Layanan dan Pengujian API

**Nama / NIM** : Ahmad Zaidan / 105224044  
**Program Studi** : Ilmu Komputer, Fakultas Sains dan Ilmu Komputer, Universitas Pertamina  
**Mata Kuliah** : Praktikum Pengembangan Aplikasi Web (052356) — Modul 9 / Pekan 10  
**Repositori** : [https://github.com/zaidanahd/TutorCare_105224044_WEB](https://github.com/zaidanahd/TutorCare_105224044_WEB)  
**Branch Kerja** : `praktikum/modul-09`  

---

## 1. Layanan Eksternal

### A. Identitas dan Ketentuan Layanan
* **Nama Layanan:** Open-Meteo Weather Forecast API (v1)
* **URL Dokumentasi:** [https://open-meteo.com/en/docs](https://open-meteo.com/en/docs)
* **Endpoint yang Dipanggil:** `https://api.open-meteo.com/v1/forecast`
* **Data yang Diambil:** Suhu udara terkini (`current=temperature_2m`) dan stempel waktu pengukuran (`time`) untuk zona waktu `Asia/Jakarta` pada koordinat sekitar kampus Universitas Pertamina (`latitude=-6.23`, `longitude=106.78`), dipetakan ke tipe `Cuaca = { suhuC: number; waktu: string }`.
* **Ketentuan Pemakaian:** Gratis untuk penggunaan nonkomersial/pendidikan tanpa memerlukan kunci API (*API key*), dengan batas pemakaian wajar hingga **10.000 panggilan API per hari** (ketentuan *fair use* Open-Meteo).

### B. Konfigurasi Environment Variable dan Keamanan Server
Seluruh panggilan ke Open-Meteo dilakukan dari sisi server melalui [`lib/eksternal/cuaca.ts`](../../lib/eksternal/cuaca.ts) yang dilindungi oleh `import "server-only";` agar build gagal apabila modul tersebut secara tidak sengaja diimpor oleh Client Component.

* **Nama Environment Variable (tanpa awalan `NEXT_PUBLIC_`):**
  * `CUACA_API_URL` — bernilai `https://api.open-meteo.com/v1/forecast` pada `.env.local` dan `https://api.open-meteo.invalid/v1/forecast` pada `.env.test` (domain `.invalid` RFC 6761 untuk isolasi pengujian).
  * `CUACA_API_KEY` — disiapkan sebagai *placeholder* opsional untuk layanan berkunci.
* **Isi `.env.example` (ikut di-commit karena baris `!.env.example` di `.gitignore`, tanpa nilai rahasia):**

```dotenv
# Konfigurasi Lingkungan (Environment Variables) TutorCare
# SALIN BERKAS INI MENJADI .env DAN SESUAIKAN NILAINYA
# PENTING: JANGAN PERNAH MENG-COMMIT BERKAS .env YANG BERISI KUNCI ASLI KE DALAM REPOSITORI!

# 1. Konfigurasi Koneksi Database PostgreSQL & Prisma 7
DATABASE_URL="postgresql://username:password@localhost:5432/tutorcare_db?schema=public"

# 2. Kunci Enkripsi Terautentikasi (AEAD) AES-256-GCM (Tugas 2 Kriptografi)
# Kunci simetris 256-bit (32 bytes) direpresentasikan dalam 64 karakter heksadesimal.
# Kunci wajib dibangkitkan menggunakan CSPRNG kriptografi aman.
# Anda dapat membangkitkan kunci baru dengan menjalankan perintah:
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
TUTORCARE_ENCRYPTION_KEY="0000000000000000000000000000000000000000000000000000000000000000"

# 3. Layanan Eksternal Open-Meteo (Modul 9)
CUACA_API_URL=
CUACA_API_KEY=
```

*(Berkas `.env`, `.env.local`, dan `.env.test` diabaikan oleh pola `.env*` di `.gitignore` dan tidak di-commit ke repositori).*

### C. Batas Waktu, Validasi, dan Fallback (`lib/eksternal/cuaca.ts` & `app/api/v1/cuaca/route.ts`)
1. **Batas Waktu (*Timeout*):** `fetch(url, { signal: AbortSignal.timeout(3000) })` membatalkan permintaan setelah **3 detik** dengan melempar `DOMException` bernama `TimeoutError` agar thread server tidak menggantung.
2. **Pemeriksaan Status HTTP:** `if (!res.ok)` mencatat kode status lewat `console.error("cuaca: status", res.status)` dan mengembalikan `null`.
3. **Validasi Kontrak Respons:** `SkemaCuaca.safeParse(await res.json())` (Zod) memverifikasi bahwa `current.time` bertipe `string` dan `current.temperature_2m` bertipe `number`; jika gagal dicatat di log lalu mengembalikan `null`.
4. **Fallback:** Fungsi `ambilCuaca()` tidak pernah melempar galat ke pemanggil. Pada kondisi jaringan putus/DNS gagal (`TypeError`) atau `TimeoutError`, blok `catch` mencatat nama galat ke log server dan mengembalikan `null`. Endpoint [`app/api/v1/cuaca/route.ts`](../../app/api/v1/cuaca/route.ts) menerjemahkan `null` menjadi respons **`503 Service Unavailable`** berformat Problem Details RFC 9457 (`application/problem+json`), sedangkan kondisi sukses dikirim bersama header `Cache-Control: no-store`.

### D. Keluaran Nyata `curl.exe -i` untuk `GET /api/v1/cuaca`

**1. Kondisi Normal (`200 OK`):**
```http
HTTP/1.1 200 OK
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
cache-control: no-store
content-type: application/json
Date: Thu, 10 Dec 2026 00:26:34 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"suhuC":27.2,"waktu":"2026-12-10T07:15"}
```

**2. Kondisi Layanan Gagal (`CUACA_API_URL` diarahkan sementara ke `https://api.open-meteo.invalid/v1/forecast` -> `503 Service Unavailable`):**
```http
HTTP/1.1 503 Service Unavailable
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 10 Dec 2026 00:32:20 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Service Unavailable","status":503,"detail":"Layanan cuaca belum dapat dihubungi. Coba lagi beberapa saat."}
```
*(Log terminal server mencatat: `cuaca: gagal TypeError`.)*

---

## 2. Strategi Cache

### A. Konfigurasi `next.config.ts` (Cache Components)
Fitur *Cache Components* diaktifkan pada [`next.config.ts`](../../next.config.ts):

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Opsi modul sebelumnya
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Modul 9: Cache Components
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
```

### B. Tabel Pengelompokan Data dan Strategi Cache

| Data Produk TutorCare | Kategori | Direktif / Mekanisme | Profil `cacheLife` | `cacheTag` | Fungsi Pembatalan Setelah Mutasi | Implementasi Terkait |
|:---|:---|:---|:---|:---|:---|:---|
| **Daftar Katalog Item (`Item`)** | Data Bersama | `"use cache"` | `'hours'` *(stale 5 mnt, revalidate 1 jam, expire 1 hari)* | `'item'` | `revalidateTag("item", "max")` di `POST`, `PATCH`, `DELETE` | [`lib/layanan/item.ts`](../../lib/layanan/item.ts) |
| **Daftar & Profil Tutor Publik (`Tutor`)** | Data Bersama | Siap `"use cache"` | `'hours'` *(usulan)* | `'tutor'` *(usulan)* | `revalidateTag("tutor", "max")` saat mutasi tutor | [`prisma/schema.prisma`](../../prisma/schema.prisma) |
| **Data Sesi Pengguna (`cookies()`)** | Data Per Pengguna | Tanpa cache bersama | — | — | — | [`lib/sesi.ts`](../../lib/sesi.ts) |
| **Reservasi Privat Siswa (`Booking`)** | Data Per Pengguna | Tanpa cache bersama | — | — | — | [`app/bookings/`](../../app/bookings/page.tsx) |
| **Data Suhu Kampus (`ambilCuaca`)** | Data Real-Time | `<Suspense>` + `Cache-Control: no-store` | — *(tidak di-cache)* | — | — | [`components/KartuCuaca.tsx`](../../components/KartuCuaca.tsx) |

### C. Hasil Pengamatan Waktu `"Data diambil pukul ... WIB"` pada `/katalog`

Pengamatan dilakukan langsung terhadap `http://localhost:3000/katalog` sebelum dan sesudah melakukan mutasi `PATCH /api/v1/item/1` (`{"judul":"Panel surya atap (diperbarui)"}`):

| Tahap Pengamatan | Waktu `"Data diambil pukul ... WIB"` | Judul Item #1 yang Tampil | Keterangan Perilaku Cache |
|:---|:---|:---|:---|
| **Muat ulang #1 (sebelum PATCH)** | `07.29.51 WIB` | `Panel surya atap` | Entri cache terisi di memori. |
| **Muat ulang #2 (sebelum PATCH)** | `07.29.51 WIB` | `Panel surya atap` | Cache HIT — waktu pengambilan tidak berubah. |
| **Muat ulang #3 (sebelum PATCH)** | `07.29.51 WIB` | `Panel surya atap` | Cache HIT — waktu pengambilan tetap konstan. |
| **Mutasi `PATCH /api/v1/item/1`** | — | *(Status `200 OK`)* | Handler memanggil `revalidateTag("item", "max")` setelah `prisma.item.update`. |
| **Muat ulang #1 (setelah PATCH)** | `07.29.51 WIB` | `Panel surya atap` *(data lama / stale)* | Pola *stale-while-revalidate* (`'max'`): respons cepat mengirim cache lama sambil memicu pembaruan cache di latar belakang. |
| **Muat ulang #2 (setelah PATCH)** | `07.30.31 WIB` | `Panel surya atap (diperbarui)` *(data baru)* | Cache baru telah selesai dibangun di latar belakang; waktu dan judul baru tampil. |

*(Setelah pengamatan selesai, judul Item #1 dikembalikan ke `Panel surya atap` agar data contoh tetap bersih).*

---

## 3. Kondisi Antarmuka

Halaman `/katalog` ([`app/katalog/page.tsx`](../../app/katalog/page.tsx)) menerapkan kondisi normal (dengan *streaming* `<Suspense>`), memuat, sebagian, dan galat:

1. **Kondisi Normal (`KartuCuaca` berhasil memuat Open-Meteo):**  
   Menampilkan waktu pengambilan cache katalog (`Data diambil pukul ... WIB`), kartu suhu terkini sekitar kampus dari Open-Meteo (`28.2 °C`), dan 6 kartu item katalog.  
   ![Kondisi Normal Halaman Katalog](img-09/kondisi-normal.png)

2. **Kondisi Memuat ([`app/katalog/loading.tsx`](../../app/katalog/loading.tsx)):**  
   Menampilkan kerangka *skeleton* (`aria-busy="true"`, teks tersembunyi `sr-only` `"Memuat katalog…"`, dan grid kartu `animate-pulse` berkolom responsif `grid-cols-1 md:grid-cols-2 lg:grid-cols-3`) selama segmen halaman menunggu data.  
   ![Kondisi Memuat Skeleton Katalog](img-09/kondisi-memuat.png)

3. **Kondisi Sebagian ([`components/KartuCuaca.tsx`](../../components/KartuCuaca.tsx) di dalam `<Suspense>`):**  
   Komponen `KartuCuaca` dibungkus batas `<Suspense fallback={<p>Memuat suhu kampus…</p>}>` sendiri di `app/katalog/page.tsx`. Saat `CUACA_API_URL` diarahkan sementara ke domain `.invalid`, `ambilCuaca()` mengembalikan `null` sehingga `KartuCuaca` menampilkan peringatan `<p role="status">` berwarna amber: *"Data suhu kampus belum tersedia. Katalog tetap dapat digunakan."* sementara seluruh daftar item katalog tetap tampil normal.  
   ![Kondisi Sebagian Kartu Cuaca Gagal](img-09/kondisi-sebagian.png)

4. **Kondisi Galat ([`app/katalog/error.tsx`](../../app/katalog/error.tsx)):**  
   Merupakan Client Component (`"use client"`) dengan `<main role="alert">`, mencatat `error.digest` via `useEffect`, menampilkan judul *"Katalog gagal dimuat"*, pesan *"Periksa koneksi Anda, lalu coba lagi."*, serta tombol **"Coba lagi"** yang memanggil `retry()`. Diuji dengan memicu `throw new Error("uji error.tsx")` sementara pada `HalamanKatalog` lalu menutup *dev overlay* Next.js.  
   ![Kondisi Galat Error Boundary Katalog](img-09/kondisi-galat.png)

---

## 4. Pengujian API

Seluruh pengujian otomatis dijalankan menggunakan **Vitest v5.1.2** (`environment: "node"`, `fileParallelism: false`, `unstubGlobals: true`) melalui [`vitest.config.mts`](../../vitest.config.mts) terhadap basis data khusus uji **`produk_test`** pada `.env.test` (terpisah dari basis data pengembangan `tutorcare_db`).

### A. Tabel Rencana & Hasil Uji Otomatis (Endpoint x Skenario x Harapan `openapi.yaml` x Hasil)

| No | Berkas Uji | Endpoint / Unit | Skenario Uji | Harapan (`docs/api/openapi.yaml`) | Hasil Aktual |
|:---:|:---|:---|:---|:---|:---:|
| 1 | `tests/api/item.test.ts` | `GET /api/v1/item` | Mengambil daftar item dari DB uji berisi 1 item sintetis | Status `200`, `data` panjang 1, `meta.total === 1` | **Lulus** (`200`) |
| 2 | `tests/api/item.test.ts` | `GET /api/v1/item` | Parameter kueri `batas=500` (> maks 50) | Status `400`, `Content-Type: application/problem+json` | **Lulus** (`400`) |
| 3 | `tests/api/item.test.ts` | `POST /api/v1/item` | Membuat item baru valid | Status `201`, header `Location: /api/v1/item/{id}`, `revalidateTag("item", "max")` dipanggil | **Lulus** (`201`) |
| 4 | `tests/api/item.test.ts` | `POST /api/v1/item` | Membuat item dengan judul duplikat (`P2002`) | Status `409`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`409`) |
| 5 | `tests/api/item.test.ts` | `POST /api/v1/item` | Body JSON rusak (`"{rusak"`) | Status `400`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`400`) |
| 6 | `tests/api/item.test.ts` | `POST /api/v1/item` | Body JSON valid dengan `judul` kosong (`""`) | Status `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| 7 | `tests/api/item.test.ts` | `POST /api/v1/item` | Body JSON valid dengan `kategori: "transportasi"` | Status `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| 8 | `tests/api/item-id.test.ts` | `GET /api/v1/item/{id}` | Mengambil detail item yang tersedia | Status `200`, properti `judul` sesuai | **Lulus** (`200`) |
| 9 | `tests/api/item-id.test.ts` | `GET /api/v1/item/{id}` | Parameter path `id` bukan angka (`abc`) | Status `400`, `application/problem+json` | **Lulus** (`400`) |
| 10 | `tests/api/item-id.test.ts` | `GET /api/v1/item/{id}` | Parameter `id` valid namun tidak ditemukan (`999999`) | Status `404`, `application/problem+json` | **Lulus** (`404`) |
| 11 | `tests/api/item-id.test.ts` | `PATCH /api/v1/item/{id}` | Memperbarui sebagian field (`{ tersedia: false }`) | Status `200`, `tersedia === false`, `revalidateTag("item", "max")` dipanggil | **Lulus** (`200`) |
| 12 | `tests/api/item-id.test.ts` | `PATCH /api/v1/item/{id}` | Mengirim `judul: ""` yang tidak lolos Zod | Status `422`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`422`) |
| 13 | `tests/api/item-id.test.ts` | `DELETE /api/v1/item/{id}` | Hapus item tanpa relasi, lalu `GET` & `DELETE` ulang | Status `204`, `revalidateTag` dipanggil; `GET` & `DELETE` ulang -> `404` | **Lulus** (`204` -> `404`) |
| 14 | `tests/api/item-id.test.ts` | `DELETE /api/v1/item/{id}` | Menghapus item yang masih memiliki relasi `Ulasan` | Status `409`, `application/problem+json`, `revalidateTag` tidak dipanggil | **Lulus** (`409`) |
| 15 | `tests/api/item-id.test.ts` | `GET /api/v1/item/{id}/ulasan` | Mengambil ulasan item ada (1 ulasan) dan item tidak ada (`999999`) | Status `200` (array panjang 1) dan `404` | **Lulus** (`200` / `404`) |
| 16 | `tests/eksternal/cuaca.test.ts` | `ambilCuaca()` | `fetch` tiruan membalas JSON Open-Meteo valid | Mengembalikan `{ suhuC: 31.2, waktu: "2026-10-16T15:30" }` & URL berisi `current=temperature_2m` | **Lulus** |
| 17 | `tests/eksternal/cuaca.test.ts` | `ambilCuaca()` | `fetch` tiruan membalas status HTTP `503` | Mencatat `cuaca: status 503` dan mengembalikan `null` | **Lulus** |
| 18 | `tests/eksternal/cuaca.test.ts` | `ambilCuaca()` | `fetch` tiruan membalas format JSON berubah (`{ current: { temp: "panas" } }`) | Mencatat `cuaca: format respons berubah` dan mengembalikan `null` | **Lulus** |
| 19 | `tests/eksternal/cuaca.test.ts` | `ambilCuaca()` | `fetch` tiruan melempar `DOMException("habis", "TimeoutError")` | Mencatat `cuaca: gagal TimeoutError` dan mengembalikan `null` | **Lulus** |
| 20 | `tests/api/cuaca.test.ts` | `GET /api/v1/cuaca` | Modul `ambilCuaca` tiruan mengembalikan data `{ suhuC: 30, waktu: "2026-10-16T15:30" }` | Status `200`, `Cache-Control: no-store`, body JSON sesuai | **Lulus** (`200`) |
| 21 | `tests/api/cuaca.test.ts` | `GET /api/v1/cuaca` | Modul `ambilCuaca` tiruan mengembalikan `null` | Status `503`, `Content-Type: application/problem+json` | **Lulus** (`503`) |

### B. Keluaran `npm run test:run`, Pemeriksaan Kode, dan `lint` OpenAPI

**1. Hasil `npm run test:run` (4 berkas uji, 21 kasus uji lulus seluruhnya):**
```text
> tutorship-nextjs@0.1.0 test:run
> vitest run --reporter=default

 RUN  v5.1.2 C:/Users/Ahmad Zaidan/OneDrive/Desktop/TutorCare/tutorship-nextjs

 ✓ tests/api/item.test.ts (7 tests) 297ms
 ✓ tests/api/item-id.test.ts (8 tests) 301ms
 ✓ tests/eksternal/cuaca.test.ts (4 tests) 33ms
 ✓ tests/api/cuaca.test.ts (2 tests) 31ms

 Test Files  4 passed (4)
      Tests  21 passed (21)
   Start at  07:36:37
   Duration  2.12s (tests 49%, import 43%, transform 5%, worker 2%, environment 1%)
```

**2. Verifikasi Isolasi Basis Data Pengembangan (`tutorcare_db`):**
* Jumlah baris tabel `"Item"` pada basis data pengembangan `tutorcare_db` **sebelum** `npm run test:run`: `6`
* Jumlah baris tabel `"Item"` pada basis data pengembangan `tutorcare_db` **sesudah** `npm run test:run`: `6` *(tidak berubah karena pengujian memakai `produk_test` di `.env.test`)*.

**3. Hasil `npx tsc --noEmit` & `npm run lint`:**
* `npx tsc --noEmit`: keluar dengan kode `0` (**0 galat tipe**).
* `npm run lint`: keluar dengan kode `0` (**0 error**, hanya 3 *warning* `@next/next/no-img-element` bawaan pada komponen UI `TutorCard.tsx` dan `app/tutors/[id]/page.tsx`).

**4. Hasil `npx @redocly/cli lint docs/api/openapi.yaml`:**
```text
validating docs\api\openapi.yaml...
[1] docs\api\openapi.yaml:156:7 at #/paths/~1cuaca/get/responses

Operation must have at least one `4XX` response.

154 | description: Meneruskan data suhu terkini sekitar kampus Universitas Pertamina dari Open-Meteo Weather Forecast API.
155 | operationId: ambilCuaca
156 | responses:
    | ^^^^^^^^^
157 |   "200":
158 |     description: Data suhu tersedia

Warning was generated by the operation-4xx-response rule.

docs\api\openapi.yaml: validated in 45ms

Woohoo! Your API description is valid. 🎉
You have 1 warning.
```
*(Terdapat 0 error. Peringatan `operation-4xx-response` muncul pada operasi `GET /cuaca` karena endpoint tersebut tidak menerima input parameter maupun body dari klien sehingga hanya mengembalikan `200` bila berhasil dan `503` bila layanan eksternal Open-Meteo gagal).*

### C. Tautan Koleksi Klien API
* Koleksi Bruno di repositori telah diperbarui dengan permintaan ke `/api/v1/cuaca`: [`docs/api/bruno/`](../api/bruno/bruno.json) (mencakup [`09-get-cuaca.bru`](../api/bruno/09-get-cuaca.bru) dengan asersi `res.status: eq 200`, `res.headers['cache-control']: eq no-store`, dan `res.body.suhuC: isNumber`).

### D. Bukti Uji Mutasi (Merusak Kode Secara Sengaja)

Untuk membuktikan uji benar-benar memverifikasi perilaku kontrak OpenAPI (bukan uji semu), fungsi `galatValidasi()` pada [`lib/api/problem.ts`](../../lib/api/problem.ts) dimutasi sementara dengan mengganti kode status `422` menjadi `400`, lalu dijalankan `npx vitest run tests/api/item.test.ts`:

**1. Keluaran saat kode dimutasi (`422` diubah menjadi `400`):**
```text
 ❯ tests/api/item.test.ts (7 tests | 2 failed) 334ms
   ✓ GET dan POST /api/v1/item (4)
   ❯ POST /api/v1/item menolak masukan salah (3)
     ✓ JSON rusak 55ms
     × judul kosong 11ms
     × kategori di luar pilihan 6ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > judul kosong
 FAIL  tests/api/item.test.ts > POST /api/v1/item menolak masukan salah > kategori di luar pilihan
AssertionError: expected 400 to be 422 // Object.is equality

- Expected
+ Received

- 422
+ 400

 ❯ tests/api/item.test.ts:88:24
```

**2. Keluaran setelah kode dikembalikan ke `422`:**
* Seluruh 4 berkas uji (**21 tests**) kembali lulus `100%` (`Test Files 4 passed (4)`, `Tests 21 passed (21)`).

---

## 5. Keputusan Teknis

1. **Alasan Pemilihan Profil `cacheLife("hours")` dan Pemisahan Data Cache:**  
   Daftar item materi pada `daftarItemPublik()` menggunakan profil `"hours"` (*stale* 5 menit, *revalidate* 1 jam, *expire* 1 hari) karena datanya identik untuk seluruh pengunjung dan tidak berubah setiap detik. Data yang bersifat per pengguna (`cookies()`, `Booking` pribadi) atau bersifat *real-time* dari jaringan eksternal (`ambilCuaca()`) sengaja tidak dimasukkan ke `"use cache"` bersama untuk mencegah risiko kebocoran data lintas pengguna serta menjaga agar informasi suhu tetap aktual dan tidak memblokir rendering halaman utama (`<Suspense>`).
2. **Alasan Pemilihan `revalidateTag("item", "max")` Dibanding `{ expire: 0 }` atau `updateTag`:**  
   * Mutasi melalui REST API (`POST`, `PATCH`, `DELETE`) berjalan di dalam **Route Handler**, sehingga fungsi `updateTag()` tidak dapat digunakan (hanya tersedia di Server Action).
   * Bentuk `revalidateTag(tag)` satu argumen sudah usang (*deprecated*) pada Next.js 16.
   * Dipilih `revalidateTag("item", "max")` alih-alih `revalidateTag("item", { expire: 0 })` karena strategi *stale-while-revalidate* memastikan pengguna berikutnya tetap memperoleh respons instan dari cache lama sembari Next.js meregenerasi data baru di latar belakang—sehingga beban kueri basis data tetap terkendali saat terjadi lonjakan permintaan bersamaan. Sebaliknya, `{ expire: 0 }` memaksa permintaan berikutnya menunggu kueri PostgreSQL selesai terlebih dahulu secara sinkron.
3. **Alasan Teknik Tiruan (*Mocking* dan *Stubbing*):**
   * **`vi.stubGlobal("fetch", vi.fn(...))`** dipakai di `tests/eksternal/cuaca.test.ts` agar implementasi nyata `ambilCuaca()` (penyusunan `URL`, `searchParams`, pemeriksaan `res.ok`, validasi Zod `SkemaCuaca`, dan blok `catch` `TimeoutError`) tetap diuji penuh tanpa mengakses jaringan internet sebenarnya. Opsi `unstubGlobals: true` di `vitest.config.mts` memulihkan `fetch` global secara otomatis setelah setiap uji.
   * **`vi.mock("@/lib/eksternal/cuaca", ...)`** dipakai di `tests/api/cuaca.test.ts` untuk mengisolasi pengujian Route Handler `GET /api/v1/cuaca` pada tingkat kontrak HTTP (`200 + Cache-Control: no-store` dan `503 + application/problem+json`).
   * **`vi.mock("next/cache", ...)`** dan **`vi.mock("server-only", () => ({}))`** diperlukan karena fungsi `next/cache` bergantung pada konteks *runtime* server Next.js sedangkan paket `server-only` melempar galat bila diimpor di luar lingkungan server Next.js; tiruan `next/cache` sekaligus membuktikan `revalidateTag("item", "max")` benar-benar dipanggil saat mutasi sukses dan tidak dipanggil saat input gagal validasi.

---

## 6. Kendala dan Penyelesaian

1. **Konflik Peer Dependency `@types/node` saat Memasang Vitest 5:**  
   * *Kendala:* Perintah `npm install -D vitest vite vite-tsconfig-paths dotenv-cli` gagal dengan galat `ERESOLVE` karena proyek masih memiliki `@types/node@^20` (bawaan Jest sebelumnya), sedangkan `vitest@5.1.2` mensyaratkan `peerOptional @types/node@"^22.0.0 || >=24.0.0"`.  
   * *Penyelesaian:* Menjalankan instalasi dengan flag `--legacy-peer-deps` sehingga seluruh paket pengujian terpasang tanpa merusak konfigurasi Jest lama.
2. **Akses `request.nextUrl.searchParams` saat Route Handler Dipanggil dari Vitest:**  
   * *Kendala:* Handler `GET /api/v1/item` pada Modul 8 awalnya membaca `request.nextUrl.searchParams`, yang hanya tersedia pada objek `NextRequest` Next.js dan menjadi `undefined` ketika dipanggil langsung di Vitest menggunakan `new Request(URL_ITEM)`.  
   * *Penyelesaian:* Mengubah pembacaan kueri di [`app/api/v1/item/route.ts`](../../app/api/v1/item/route.ts) menjadi `new URL(request.url).searchParams` (dengan tipe `NextRequest | Request`), sehingga kompatibel penuh baik di runtime Next.js maupun di Vitest.
3. **Urutan Pembersihan Foreign Key `onDelete: Restrict` di `beforeEach`:**  
   * *Kendala:* Pemanggilan `await prisma.item.deleteMany()` langsung pada `beforeEach` berpotensi gagal terkena batasan *foreign key* jika pengujian sebelumnya membuat baris `Ulasan` (`onDelete: Restrict`).  
   * *Penyelesaian:* Menambahkan `await prisma.ulasan.deleteMany()` sebelum `await prisma.item.deleteMany()` pada setiap `beforeEach` di berkas uji API.

---

## 7. Catatan Pemanfaatan AI

* **Alat yang Digunakan:** Antigravity AI Coding Assistant.
* **Ringkasan Prompt Utama yang Digunakan per Bagian (mengikuti Panduan Prompt Modul 9):**
  * **Prompt 0 (Inspeksi Konteks):** Memetakan `package.json`, `next.config.ts`, `prisma/schema.prisma`, `app/api/v1`, `lib/api/problem.ts`, `docs/api/openapi.yaml`, dan `app/katalog`.
  * **Prompt 1 (Persiapan):** Memasang `vitest`, `vite`, `vite-tsconfig-paths`, `dotenv-cli`, menyiapkan basis data `produk_test`, `.env.test`, serta menjalankan `npm run db:test`.
  * **Prompt 2 (Layanan Eksternal):** Membuat `lib/eksternal/cuaca.ts`, `app/api/v1/cuaca/route.ts`, memperbarui `.env.example`, `.env.local`, dan kontrak `/cuaca` di `docs/api/openapi.yaml`.
  * **Prompt 3 (Cache Components & Revalidasi):** Mengaktifkan `cacheComponents: true` & `partialPrefetching: true` di `next.config.ts`, membuat `lib/layanan/item.ts`, memperbarui `app/katalog/page.tsx`, serta menambahkan `revalidateTag("item", "max")` pada Route Handler `POST`/`PATCH`/`DELETE`.
  * **Prompt 4 (Kondisi Antarmuka):** Membuat `components/KartuCuaca.tsx`, memperbarui `app/katalog/loading.tsx`, dan menambahkan `app/katalog/error.tsx`.
  * **Prompt 5 & 6 (Vitest, Tiruan, & Uji Mutasi):** Menyusun `vitest.config.mts`, 4 berkas uji (`21` kasus uji), melakukan uji mutasi `422 -> 400`, dan memverifikasi seluruh pemeriksaan akhir.
  * **Prompt 8 (Dokumen Teknis):** Menyusun berkas [`docs/praktikum/modul-09.md`](modul-09.md) berdasarkan artefak dan keluaran nyata repositori.
* **Cara Memverifikasi:**
  1. Memeriksa setiap status dan header harapan di berkas uji terhadap kontrak [`docs/api/openapi.yaml`](../api/openapi.yaml).
  2. Menjalankan langsung `npm run test:run` (`21/21` lulus), uji mutasi (`2 failed` dengan `expected 400 to be 422` lalu kembali `21/21` lulus), `npx tsc --noEmit`, `npm run lint`, dan `npx @redocly/cli lint docs/api/openapi.yaml`.
  3. Menguji langsung server dev lokal (`curl.exe -i /api/v1/cuaca` untuk `200` dan `503` dengan `.invalid`, pengamatan *cache timestamp* `/katalog`, dan verifikasi `6` baris pada DB pengembangan `tutorcare_db`).
