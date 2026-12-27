import { z } from "zod";

export const KATEGORI = ["energi", "lingkungan", "kampus"] as const;

// Aturan field bersama: formulir Modul 5 dan API Modul 8
export const skemaItemDasar = z.strictObject({
  judul: z
    .string()
    .trim()
    .min(3, "Judul minimal 3 karakter")
    .max(80, "Judul maksimal 80 karakter"),
  kategori: z.enum(KATEGORI, { error: "Kategori tidak dikenal" }),
  deskripsi: z.string().trim().max(500, "Deskripsi maksimal 500 karakter"),
});

// POST: JSON bertipe; tersedia boleh tidak dikirim
export const skemaItemBaru = z.strictObject({
  ...skemaItemDasar.shape,
  tersedia: z.boolean().default(true),
});

// Kompatibilitas dengan kode formulir Modul 5
export const skemaItem = skemaItemBaru;
export type MasukanItem = z.infer<typeof skemaItem>;

// PATCH: semua field opsional, tetapi minimal satu dikirim
export const skemaItemUbah = z
  .strictObject({
    ...skemaItemDasar.shape,
    tersedia: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, {
    error: "Kirim minimal satu field yang diubah.",
  });

export const skemaKueriItem = z.object({
  halaman: z.coerce.number().int().min(1).default(1),
  batas: z.coerce.number().int().min(1).max(50).default(10),
  kategori: z.enum(KATEGORI).optional(),
});

export const skemaId = z.coerce.number().int().positive();

// Entitas Ulasan
export const skemaUlasan = z.object({
  nama: z
    .string()
    .trim()
    .min(2, "Nama minimal 2 karakter")
    .max(60, "Nama maksimal 60 karakter"),
  nilai: z
    .coerce
    .number()
    .int("Nilai harus berupa bilangan bulat")
    .min(1, "Nilai minimal 1")
    .max(5, "Nilai maksimal 5"),
  komentar: z
    .string()
    .trim()
    .min(5, "Komentar minimal 5 karakter")
    .max(500, "Komentar maksimal 500 karakter"),
});

export type MasukanUlasan = z.infer<typeof skemaUlasan>;

// Masuk / Autentikasi
export const skemaMasuk = z.object({
  email: z.email("Format email tidak valid"),
  kataSandi: z.string().min(8, "Kata sandi minimal 8 karakter"),
});

export type MasukanMasuk = z.infer<typeof skemaMasuk>;
