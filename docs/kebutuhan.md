# Dokumen Kebutuhan Produk — TutorCare

Platform Edukasi dan Bimbingan Belajar (TutorCare)

---

## Daftar Kebutuhan Fungsional Produk

| ID Kebutuhan | Nama Kebutuhan | Deskripsi Fungsional | Entitas Terkait |
|:---:|:---|:---|:---:|
| **KBT-01** | Menampilkan Katalog Materi Pembelajaran | Pengguna dan sistem klien dapat melihat seluruh daftar materi/modul bimbingan belajar yang terdaftar di platform TutorCare. | `Item` |
| **KBT-02** | Menampilkan Detail Materi Pembelajaran | Pengguna dapat melihat informasi rinci satu materi belajar spesifik, mencakup judul, kategori, deskripsi, status ketersediaan, dan ulasan siswa. | `Item`, `Ulasan` |
| **KBT-03** | Menambahkan Materi Pembelajaran Baru | Pengajar atau administrator dapat mendaftarkan materi modul bimbingan baru ke dalam katalog sistem. | `Item` |
| **KBT-04** | Memperbarui Data Materi Pembelajaran | Pengajar atau administrator dapat mengubah atribut materi (judul, deskripsi, kategori, atau ketersediaan). | `Item` |
| **KBT-05** | Menghapus Materi Pembelajaran | Administrator dapat menghapus materi dari sistem dengan memperhatikan integritas data ulasan. | `Item` |
| **KBT-06** | Mengirimkan Ulasan dan Rating Materi | Siswa dapat mengirimkan umpan balik berupa ulasan teks dan nilai rating (1–5) untuk materi tertentu. | `Ulasan`, `Item` |
| **KBT-07** | Menampilkan Profil Tutor | Calon siswa dapat mencari dan menelaah profil pengajar bimbingan belajar. | `Tutor` |
| **KBT-08** | Membuat Reservasi Sesi Belajar | Siswa dapat memesan jadwal bimbingan belajar privat kepada tutor pilihannya. | `Booking`, `Tutor` |
