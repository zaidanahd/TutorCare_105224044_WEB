import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";

// Data bersama: sama untuk semua pengunjung dan jarang berubah
export async function daftarItemPublik() {
  "use cache";
  cacheLife("hours");
  cacheTag("item");
  const items = await prisma.item.findMany({ orderBy: { id: "asc" } });
  // Waktu pengambilan ikut tersimpan sehingga perilaku cache dapat diamati
  return { items, diambilPada: new Date().toISOString() };
}
