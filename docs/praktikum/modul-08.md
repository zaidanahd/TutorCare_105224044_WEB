# Dokumen Teknis Modul 8 — RESTful API dengan Route Handlers

**Nama / NIM** : Ahmad Zaidan / 105224044  
**Program Studi** : Ilmu Komputer, Fakultas Sains dan Ilmu Komputer, Universitas Pertamina  
**Mata Kuliah** : Praktikum Pengembangan Aplikasi Web (052356) — Modul 8 / Pekan 9  
**Repositori** : [https://github.com/zaidanahd/TutorCare_105224044_WEB](https://github.com/zaidanahd/TutorCare_105224044_WEB)  
**Branch Kerja** : `praktikum/modul-08`  

---

## 1. Daftar Endpoint

API RESTful produk **TutorCare** diletakkan di bawah prefiks `/api/v1` sebagai kontrak versi pertama untuk entitas praktikum `Item` (materi pembelajaran katalog) dan entitas berelasinya `Ulasan`, sesuai kebutuhan fungsional pada [`docs/kebutuhan.md`](../kebutuhan.md).

| No | Metode | Path di bawah `/api/v1` | Kebutuhan (`docs/kebutuhan.md`) | Sifat HTTP (RFC 9110) | Kode Status yang Mungkin | Deskripsi Operasi |
|:---:|:---|:---|:---:|:---|:---|:---|
| 1 | `GET` | `/api/v1/item` | **KBT-01** | Aman, Idempoten | `200`, `400`, `500` | Mengambil daftar item katalog dengan paginasi (`halaman`, `batas`) dan filter opsional `kategori`. |
| 2 | `POST` | `/api/v1/item` | **KBT-03** | Tidak Aman, Tidak Idempoten | `201`, `400`, `409`, `422`, `500` | Menambahkan item baru ke basis data; mengembalikan header `Location`. |
| 3 | `GET` | `/api/v1/item/{id}` | **KBT-02** | Aman, Idempoten | `200`, `400`, `404`, `405`, `500` | Mengambil detail satu item berdasarkan `id` bilangan bulat positif. |
| 4 | `PATCH` | `/api/v1/item/{id}` | **KBT-04** | Tidak Aman, Tidak Dijamin Idempoten | `200`, `400`, `404`, `405`, `409`, `422`, `500` | Memperbarui sebagian atribut item (`judul`, `kategori`, `deskripsi`, `tersedia`). |
| 5 | `DELETE` | `/api/v1/item/{id}` | **KBT-05** | Tidak Aman, Idempoten | `204`, `400`, `404`, `405`, `409`, `500` | Menghapus item jika tidak memiliki relasi `Ulasan`; menolak dengan `409` jika masih berelasi. |
| 6 | `GET` | `/api/v1/item/{id}/ulasan` | **KBT-02**, **KBT-06** | Aman, Idempoten | `200`, `400`, `404`, `405`, `500` | Mengambil seluruh daftar ulasan milik suatu item (diurutkan dari terbaru). |

*Catatan:* Metode HTTP lain yang tidak diekspor (misalnya `PUT /api/v1/item/{id}`) secara otomatis ditolak oleh Next.js App Router dengan status **`405 Method Not Allowed`**, sedangkan `OPTIONS` mengembalikan `204 No Content` beserta header `Allow`.

---

## 2. Implementasi Route Handler dan Validasi

### A. Struktur Folder `app/api/v1` dan `lib/`

Sesuai arsitektur Next.js App Router, berkas `route.ts` dipisahkan sepenuhnya dari segmen halaman (`page.tsx`) di bawah direktori `app/api/v1`:

```text
tutorship-nextjs/
├── app/
│   └── api/
│       └── v1/
│           └── item/
│               ├── route.ts               # Handler GET (koleksi) & POST (buat item)
│               └── [id]/
│                   ├── route.ts           # Handler GET, PATCH, DELETE item tunggal
│                   └── ulasan/
│                       └── route.ts       # Handler GET ulasan berelasi
├── lib/
│   ├── skema.ts                           # Skema validasi Zod 4 bersama (Form & API)
│   └── api/
│       └── problem.ts                     # Helper Problem Details RFC 9457 & parser aman
├── docs/
│   └── api/
│       ├── openapi.yaml                   # Kontrak spesifikasi OpenAPI 3.1.0
│       ├── index.html                     # Dokumentasi HTML hasil build Redocly CLI
│       └── bruno/                         # Koleksi pengujian API Bruno (8 berkas .bru)
└── redocly.yaml                           # Konfigurasi linter Redocly CLI
```

### B. Isi Helper Galat `lib/api/problem.ts`

Berkas [`lib/api/problem.ts`](../../lib/api/problem.ts) menstandarkan seluruh respons galat API sesuai spesifikasi **RFC 9457 (Problem Details for HTTP APIs)** dengan header eksplisit `Content-Type: application/problem+json`:

```ts
import { z } from "zod";
import { skemaId } from "@/lib/skema";

export function problem(
  status: number,
  title: string,
  extra: Record<string, unknown> = {},
) {
  return Response.json(
    { type: "about:blank", title, status, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } },
  );
}

export function galatValidasi(error: z.ZodError) {
  const { formErrors, fieldErrors } = z.flattenError(error);
  return problem(422, "Unprocessable Content", {
    detail: formErrors[0] ?? "Data tidak lolos validasi.",
    errors: fieldErrors,
  });
}

export async function bacaJson(request: Request) {
  try {
    return { ok: true as const, data: (await request.json()) as unknown };
  } catch {
    const res = problem(400, "Bad Request", {
      detail: "Body harus JSON yang valid.",
    });
    return { ok: false as const, res };
  }
}

export async function bacaId(params: Promise<{ id: string }>) {
  const hasil = skemaId.safeParse((await params).id);
  return hasil.success ? hasil.data : null;
}
```

Ringkasan fungsi setiap helper:
1. `problem()`: membentuk objek JSON RFC 9457 (`type`, `title`, `status`, ditambah properti opsional seperti `detail` dan `errors`) dengan header `Content-Type: application/problem+json`.
2. `galatValidasi()`: mengekstrak `formErrors` dan `fieldErrors` menggunakan `z.flattenError(error)` (Zod 4) dan mengembalikannya dengan kode status `422 Unprocessable Content`.
3. `bacaJson()`: memanggil `await request.json()` di dalam blok `try/catch` agar JSON rusak tidak menyebabkan error `500 SyntaxError`, melainkan langsung mengembalikan respons `400 Bad Request`.
4. `bacaId()`: meng-*await* `params` (karena di Next.js 15/16 `params` bertipe `Promise<{ id: string }>`) lalu memvalidasinya dengan `skemaId` sebelum kueri Prisma dijalankan.

### C. Skema Zod yang Dipakai (`lib/skema.ts`)

Aturan validasi pada [`lib/skema.ts`](../../lib/skema.ts) ditulis sekali (*single source of truth*) dan digunakan bersama oleh Server Action formulir Modul 5 maupun Route Handler API Modul 8:

* **Body JSON `POST /api/v1/item` (`skemaItemDasar` & `skemaItemBaru`):**
  * `judul`: string di-*trim*, minimal 3 karakter, maksimal 80 karakter.
  * `kategori`: enum `["energi", "lingkungan", "kampus"]`.
  * `deskripsi`: string di-*trim*, maksimal 500 karakter.
  * `tersedia`: boolean dengan nilai bawaan `true` jika tidak dikirim.
  * *(Untuk kompatibilitas formulir Modul 5 di `app/katalog/actions.ts`, `skemaItem` diekspor sebagai alias dari `skemaItemBaru` sehingga fitur lama tetap berjalan tanpa galat).*
* **Body JSON `PATCH /api/v1/item/{id}` (`skemaItemUbah`):**
  * Seluruh field (`judul`, `kategori`, `deskripsi`, `tersedia`) dibuat opsional melalui `.partial()`.
  * Ditambahkan `.refine((o) => Object.keys(o).length > 0, { error: "Kirim minimal satu field yang diubah." })` untuk menolak body objek kosong `{}` dengan status `422`.
* **Parameter Kueri `GET /api/v1/item` (`skemaKueriItem`):**
  * `halaman`: `z.coerce.number().int().min(1).default(1)`
  * `batas`: `z.coerce.number().int().min(1).max(50).default(10)`
  * `kategori`: `z.enum(KATEGORI).optional()`
* **Parameter Path `{id}` (`skemaId`):**
  * `z.coerce.number().int().positive()` — menolak string non-angka (`abc`), `0`, bilangan negatif (`-3`), dan desimal (`1.5`).

### D. Aturan Pemetaan Hasil ke Kode Status

| Kode Status | Kondisi Pemicu di Route Handler |
|:---:|:---|
| **200 OK** | Permintaan `GET` daftar/detail/ulasan atau `PATCH` berhasil memproses data. |
| **201 Created** | Permintaan `POST /api/v1/item` berhasil membuat rekaman baru; menyertakan header `Location: /api/v1/item/{id}`. |
| **204 No Content** | Permintaan `DELETE /api/v1/item/{id}` berhasil menghapus item tanpa mengembalikan body (`new Response(null, { status: 204 })`). |
| **400 Bad Request** | Bentuk/sintaks permintaan rusak: body bukan JSON valid (`bacaJson`), parameter path `id` tidak valid (`bacaId === null`), atau parameter kueri tidak valid (`halaman < 1`, `batas > 50`, `kategori` salah). |
| **404 Not Found** | Parameter `id` valid secara numerik, tetapi rekaman `Item` tidak ditemukan di basis data (`findUnique === null` atau Prisma melempar kode galat `P2025` saat `update`/`delete`). |
| **405 Method Not Allowed** | Metode HTTP tidak diekspor pada berkas `route.ts` yang dituju (ditangani otomatis oleh Next.js, misalnya `PUT /api/v1/item/1`). |
| **409 Conflict** | Operasi bertentangan dengan keadaan data saat ini: (1) `DELETE /api/v1/item/{id}` ketika `prisma.ulasan.count({ where: { itemId: id } }) > 0`, atau (2) pelanggaran constraint unik judul `P2002` saat `POST`/`PATCH`. |
| **422 Unprocessable Content** | Body berformat JSON yang valid secara sintaks, tetapi isinya gagal memenuhi skema validasi bisnis Zod (`skemaItemBaru` atau `skemaItemUbah`, termasuk body `{}`). |

---

## 3. Format Galat Problem Details

Seluruh galat API mengembalikan body JSON RFC 9457 dengan header `content-type: application/problem+json`. Berikut contoh respons nyata hasil pengujian langsung terhadap server lokal:

### 1. Respons `400 Bad Request` (Parameter kueri `batas=500`)
```http
HTTP/1.1 400 Bad Request
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 11:03:04 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Bad Request","status":400,"detail":"Parameter kueri tidak valid.","errors":{"batas":["Too big: expected number to be <=50"]}}
```

### 2. Respons `404 Not Found` (`GET /api/v1/item/99999`)
```http
HTTP/1.1 404 Not Found
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 11:03:06 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Not Found","status":404,"detail":"Item 99999 tidak ditemukan."}
```

### 3. Respons `409 Conflict` (`DELETE /api/v1/item/1` yang masih memiliki ulasan)
```http
HTTP/1.1 409 Conflict
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 11:03:06 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Conflict","status":409,"detail":"Item 1 masih memiliki 1 ulasan."}
```

### 4. Respons `422 Unprocessable Content` (`POST /api/v1/item` dengan isi tidak lolos validasi)
```http
HTTP/1.1 422 Unprocessable Entity
vary: rsc, next-router-state-tree, next-router-prefetch, next-router-segment-prefetch
content-type: application/problem+json
Date: Thu, 03 Dec 2026 11:03:06 GMT
Connection: keep-alive
Keep-Alive: timeout=5
Transfer-Encoding: chunked

{"type":"about:blank","title":"Unprocessable Content","status":422,"detail":"Data tidak lolos validasi.","errors":{"judul":["Judul minimal 3 karakter"],"kategori":["Kategori tidak dikenal"]}}
```

*(Catatan teknis: Status line HTTP dari runtime Node.js menampilkan alasan historis `Unprocessable Entity` untuk kode 422, sementara properti `title` di dalam body Problem Details mengikuti nomenklatur terbaru RFC 9110 yaitu `"Unprocessable Content"`.)*

---

## 4. Spesifikasi OpenAPI

* **Berkas Spesifikasi OpenAPI 3.1.0:** [`docs/api/openapi.yaml`](../api/openapi.yaml)
* **Konfigurasi Linter:** [`redocly.yaml`](../../redocly.yaml)
* **Dokumentasi HTML Interaktif:** [`docs/api/index.html`](../api/index.html) (dihasilkan via `npx @redocly/cli build-docs docs/api/openapi.yaml -o docs/api/index.html`, ukuran 299 KiB, menampilkan seluruh 6 operasi endpoint).

### Keluaran `npx @redocly/cli lint docs/api/openapi.yaml`

```text
validating docs\api\openapi.yaml...
docs\api\openapi.yaml: validated in 39ms

Woohoo! Your API description is valid. 🎉
```
*(0 errors, 0 warnings).*

### Selisih antara Spesifikasi Awal dan Implementasi Kode serta Perbaikannya

1. **Atribut Tambahan pada Respons Model Prisma `Item`:**  
   Pada contoh modul awal, skema `Item` hanya memetakan `ItemBaru` + `id`. Ketika diperiksa terhadap respons aktual `prisma.item.findMany()` dan `create()`, Prisma juga mengembalikan `gambar` (`String?`) dan `dibuatPada` (`DateTime`). **Perbaikan:** Menambahkan field `gambar` dengan tipe OpenAPI 3.1 `type: [string, "null"]` dan `dibuatPada` (`format: date-time`) ke dalam `components.schemas.Item` pada `docs/api/openapi.yaml`.
2. **Penanganan Konflik Judul Unik (`P2002`) pada `POST` dan `PATCH`:**  
   Pada `prisma/schema.prisma`, kolom `judul` memiliki constraint `@unique`. Tanpa penanganan eksplisit, mengirim judul duplikat akan menghasilkan `500 Internal Server Error`. **Perbaikan:** Menambahkan penangkapan galat `PrismaClientKnownRequestError` kode `P2002` pada handler `POST` dan `PATCH` untuk mengembalikan `409 Conflict` Problem Details, serta mendaftarkan respons `"409"` pada operasi `post /item` dan `patch /item/{id}` di `docs/api/openapi.yaml`.
3. **Konfigurasi `security` dan Server Lokal pada Redocly:**  
   Aturan bawaan `recommended` di Redocly CLI mewajibkan `security` terdefinisi serta URL server tidak memakai `example.com`. **Perbaikan:** Menetapkan `security: []` pada tingkat root `openapi.yaml` (autentikasi akan ditambahkan pada Modul 10) dan menonaktifkan aturan `no-server-example.com: off` di `redocly.yaml`.

---

## 5. Hasil Pengujian Manual

Pengujian dilakukan langsung terhadap server Next.js lokal (`http://localhost:3000/api/v1`) yang terhubung ke database PostgreSQL (`tutorcare_db`) berisi 6 item dummy (`id` 1–6) dengan masing-masing 1 ulasan berelasi.

### A. Tabel Kasus Uji (15 Skenario Utama + 1 Ekstra `OPTIONS`)

| No | Permintaan | Status Harapan | Status Aktual | Hasil |
|:---:|:---|:---:|:---:|:---:|
| 1 | `GET /api/v1/item?batas=2` | `200` | `200 OK` | **Lulus** |
| 2 | `GET /api/v1/item?batas=500` | `400` | `400 Bad Request` | **Lulus** |
| 3 | `GET /api/v1/item/1` | `200` | `200 OK` | **Lulus** |
| 4 | `GET /api/v1/item/abc` | `400` | `400 Bad Request` | **Lulus** |
| 5 | `GET /api/v1/item/99999` | `404` | `404 Not Found` | **Lulus** |
| 6 | `POST /api/v1/item` (JSON valid) | `201` | `201 Created` (`Location: /api/v1/item/8`) | **Lulus** |
| 7 | `POST /api/v1/item` (JSON rusak: `{"judul":`) | `400` | `400 Bad Request` | **Lulus** |
| 8 | `POST /api/v1/item` (isi invalid: judul `"ab"`, kategori `"transportasi"`) | `422` | `422 Unprocessable Entity` | **Lulus** |
| 9 | `PATCH /api/v1/item/1` (`{"tersedia":false}`) | `200` | `200 OK` | **Lulus** |
| 10 | `PATCH /api/v1/item/1` (body kosong `{}`) | `422` | `422 Unprocessable Entity` | **Lulus** |
| 11 | `DELETE /api/v1/item/8` (item baru tanpa relasi) | `204` | `204 No Content` | **Lulus** |
| 12 | `DELETE /api/v1/item/8` (diulang pada ID yang sama) | `404` | `404 Not Found` | **Lulus** |
| 13 | `DELETE /api/v1/item/1` (item masih memiliki 1 ulasan) | `409` | `409 Conflict` | **Lulus** |
| 14 | `GET /api/v1/item/1/ulasan` | `200` | `200 OK` | **Lulus** |
| 15 | `PUT /api/v1/item/1` (metode tidak diekspor) | `405` | `405 Method Not Allowed` | **Lulus** |
| 16 | `OPTIONS /api/v1/item/1` *(ekstra)* | `204` | `204 No Content` (`allow: DELETE, GET, HEAD, OPTIONS, PATCH`) | **Lulus** |

**Persentase Kasus Lulus:** `16 / 16` (**100% Lulus** — melampaui indikator minimal 12 kasus dan 90% lulus).

### B. Bukti Keluaran `curl -i` Representatif

```http
=== GET /api/v1/item?batas=2 ===
HTTP/1.1 200 OK
content-type: application/json

{"data":[{"id":1,"judul":"Panel surya atap","kategori":"energi","deskripsi":"Pemantauan produksi listrik harian.","tersedia":true,"gambar":null,"dibuatPada":"2026-11-04T01:31:24.869Z"},{"id":2,"judul":"Modul Praktikum Next.js","kategori":"kampus","deskripsi":"Panduan praktikum pemrograman web Next.js App Router.","tersedia":true,"gambar":null,"dibuatPada":"2026-11-04T01:31:24.891Z"}],"meta":{"halaman":1,"batas":2,"total":7}}

=== POST /api/v1/item (valid) ===
HTTP/1.1 201 Created
content-type: application/json
location: /api/v1/item/8

{"id":8,"judul":"Kit Sensor IoT Kampus","kategori":"kampus","deskripsi":"Sensor pemantau energi ruang kelas pintar","tersedia":true,"gambar":null,"dibuatPada":"2026-12-03T11:03:06.237Z"}

=== DELETE /api/v1/item/8 -> ulang DELETE /api/v1/item/8 ===
HTTP/1.1 204 No Content

HTTP/1.1 404 Not Found
content-type: application/problem+json
{"type":"about:blank","title":"Not Found","status":404,"detail":"Item 8 tidak ditemukan."}

=== GET /api/v1/item/1/ulasan ===
HTTP/1.1 200 OK
content-type: application/json
{"data":[{"id":1,"nama":"Pengguna Uji","nilai":4,"komentar":"Ulasan sintetis untuk pengujian.","dibuatPada":"2026-11-04T01:31:24.884Z","itemId":1}]}

=== PUT /api/v1/item/1 & OPTIONS /api/v1/item/1 ===
HTTP/1.1 405 Method Not Allowed

HTTP/1.1 204 No Content
allow: DELETE, GET, HEAD, OPTIONS, PATCH
```

### C. Koleksi Bruno & Pemeriksaan Kualitas Kode

* **Koleksi Bruno:** Disimpan di [`docs/api/bruno/`](../api/bruno/bruno.json) yang terdiri atas 8 berkas `.bru` (`01-get-daftar-item.bru` s.d. `08-get-ulasan-item.bru`) lengkap dengan blok `assert` untuk verifikasi `res.status`, header `location`, dan struktur JSON di Bruno Runner.
* **Pemeriksaan Tipe (`npx tsc --noEmit`):** Selesai dengan kode keluar `0` (0 galat).
* **Lint Kode (`npm run lint`):** Selesai dengan kode keluar `0` (`0 errors`, hanya 3 *warning* `@next/next/no-img-element` bawaan di komponen UI `TutorCard.tsx` dan `app/tutors/[id]/page.tsx`).

---

## 6. Keputusan Teknis dan Kendala

1. **Pemilihan Kode Status `400 Bad Request` vs `422 Unprocessable Content` (RFC 9110 & RFC 9457):**
   * **`400 Bad Request`** digunakan ketika *bentuk sintaksis permintaan rusak atau tidak dapat diparsing*, seperti body bukan JSON valid, parameter path `id` bukan bilangan bulat positif (`id=abc`, `id=0`, `id=-3`), atau parameter kueri di luar domain batas paginasi (`batas=500`).
   * **`422 Unprocessable Content`** digunakan ketika permintaan memiliki payload JSON yang valid secara sintaks dan terbaca oleh server, tetapi *gagal memenuhi aturan validasi semantik/bisnis* yang ditetapkan pada skema Zod (misalnya `judul` kurang dari 3 karakter, `kategori` di luar enum `["energi", "lingkungan", "kampus"]`, atau mengirim objek kosong `{}` pada `PATCH`).
   * Pemisahan ini sejalan dengan **RFC 9110** dan **RFC 9457**, di mana klien dapat langsung membedakan apakah perlu memperbaiki format encoding/parameter URL (`400`) atau memperbaiki isi input formulir pengguna berdasarkan rincian `errors` per field (`422`).
2. **Penggunaan `409 Conflict` pada `DELETE` dan Integritas `onDelete: Restrict`:**
   * Pada `prisma/schema.prisma`, relasi `Ulasan` terhadap `Item` menggunakan aturan **`onDelete: Restrict`** (bukan `Cascade`). Apabila `prisma.item.delete()` langsung dipanggil pada item yang memiliki ulasan, PostgreSQL akan melempar galat foreign key constraint (`P2003`) yang berujung `500`.
   * Keputusan desain API: sebelum menghapus item, server memeriksa `prisma.ulasan.count({ where: { itemId: id } })`. Jika hasilnya `> 0`, server mengembalikan **`409 Conflict`** dengan pesan aman agar histori ulasan siswa tidak hilang secara diam-diam tanpa kesadaran administrator. Hal ini menjaga integritas referensial data dibandingkan penghapusan berantai (`Cascade`).
3. **Batas Maksimum Paginasi (`batas <= 50`) dan Konsistensi Transaksi:**
   * Parameter kueri `batas` dibatasi maksimum `50` pada `skemaKueriItem`. Tanpa batas atas di sisi server, klien yang mengirim `batas=1000000` dapat memicu pembacaan tabel penuh dan membebani memori server maupun koneksi PostgreSQL.
   * Kueri `findMany` dan `count` dibungkus dalam satu transaksi `prisma.$transaction([...])` agar jumlah `meta.total` selalu konsisten secara atomik dengan irisan `data` yang dikembalikan pada halaman yang sama.
4. **Struktur Path `/api/v1/...`:**
   * Seluruh endpoint ditempatkan di bawah `/api/v1` agar terisolasi dari segmen antarmuka halaman (`page.tsx`) serta memberikan jaminan *backward compatibility* kontrak API sebelum perubahan besar di versi berikutnya (`/api/v2`).
5. **Kendala yang Ditemui dan Penyelesaiannya:**
   * **Kutip JSON `curl` di PowerShell Windows:** PowerShell menafsirkan tanda kutip ganda/tunggal berbeda dari shell Bash sehingga `curl` inline sempat mengirimkan payload terpotong yang memicu `400 Bad Request` (`Body harus JSON yang valid.`). Masalah diselesaikan menggunakan `curl.exe` dengan opsi `--data "@file.json"` (atau menjalankan di Git Bash).
   * **Cache Turbopack pada `.next`:** Terjadi error pembacaan file `.sst` cache lama Turbopack saat merestart server setelah perubahan struktur folder `app/api`. Masalah terselesaikan setelah membersihkan direktori `.next` dan menjalankan ulang `npm run dev`.

---

## 7. Catatan Pemanfaatan AI

* **Alat yang Digunakan:** Antigravity AI Coding Assistant.
* **Perintah Utama yang Digunakan (mengikuti Panduan Pengajar Modul 8):**
  * Inspeksi proyek (*Prompt 0*) untuk memetakan `prisma/schema.prisma`, `lib/skema.ts`, `docs/kebutuhan.md`, dan struktur `app/api/v1`.
  * Implementasi lanjutan Step 2–6: pembuatan [`app/api/v1/item/[id]/route.ts`](../../app/api/v1/item/[id]/route.ts), [`app/api/v1/item/[id]/ulasan/route.ts`](../../app/api/v1/item/[id]/ulasan/route.ts), kontrak [`docs/api/openapi.yaml`](../api/openapi.yaml), konfigurasi [`redocly.yaml`](../../redocly.yaml), koleksi Bruno [`docs/api/bruno/`](../api/bruno/bruno.json), serta penyusunan dokumen teknis [`docs/praktikum/modul-08.md`](modul-08.md).
* **Cara Memverifikasi:**
  1. Memeriksa kesesuaian tipe TypeScript di seluruh repositori dengan `npx tsc --noEmit` (hasil: 0 galat).
  2. Memeriksa aturan linter Next.js dengan `npm run lint` (hasil: 0 galat).
  3. Memvalidasi kontrak OpenAPI 3.1.0 dengan `npx @redocly/cli lint docs/api/openapi.yaml` (hasil: valid, 0 galat, 0 peringatan) dan membangun pratinjau HTML `docs/api/index.html`.
  4. Menjalankan pengujian HTTP langsung menggunakan `curl.exe -i` untuk seluruh 16 kasus uji (termasuk kasus positif, validasi 400/422, ketiadaan data 404, konflik relasi 409, metode tidak didukung 405, dan `OPTIONS`) terhadap server dev lokal dan PostgreSQL.
