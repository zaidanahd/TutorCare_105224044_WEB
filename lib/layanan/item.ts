import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { cakupanItem, type Pengguna } from "@/lib/otorisasi";
import type { MasukanItem } from "@/lib/skema";

// Data bersama: sama untuk semua pengunjung dan jarang berubah (Modul 9)
export async function daftarItemPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("item");
  const items = await prisma.item.findMany({ orderBy: { id: "asc" } });
  // Waktu pengambilan ikut tersimpan sehingga perilaku cache dapat diamati
  return { items, diambilPada: new Date().toISOString() };
}

// Data berkepemilikan (Modul 10 & 12)
export function daftarItemMilik(p: Pengguna) {
  return prisma.item.findMany({
    where: cakupanItem(p),
    select: { id: true, judul: true, kategori: true, tersedia: true },
    orderBy: { id: "desc" },
  });
}

export function ambilItemMilik(p: Pengguna, id: number) {
  return prisma.item.findFirst({
    where: { id, ...cakupanItem(p) },
    select: { id: true, judul: true, kategori: true, tersedia: true, pemilikId: true },
  });
}

export async function hapusItemMilik(p: Pengguna, id: number) {
  const hasil = await prisma.item.deleteMany({
    where: { id, ...cakupanItem(p) },
  });
  return hasil.count > 0; // false: tidak ada, atau bukan milik p
}

export function buatItemMilik(p: Pengguna, data: MasukanItem) {
  // pemilikId selalu dari sesi, tidak pernah dari formulir
  return prisma.item.create({ data: { ...data, pemilikId: p.id } });
}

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
