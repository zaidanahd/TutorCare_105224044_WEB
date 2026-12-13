import type { Pengguna } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";

export const A: Pengguna = { id: "uji-a", peran: "PENGGUNA" };
export const B: Pengguna = { id: "uji-b", peran: "PENGGUNA" };
export const ADMIN: Pengguna = { id: "uji-admin", peran: "ADMIN" };

export async function buatDataUji() {
  await prisma.ulasan.deleteMany();
  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.user.deleteMany();

  await prisma.user.createMany({
    data: [
      { id: A.id, name: "Pengguna A", email: "a@contoh.test", role: A.peran },
      { id: B.id, name: "Pengguna B", email: "b@contoh.test", role: B.peran },
      {
        id: ADMIN.id,
        name: "Admin Uji",
        email: "admin@contoh.test",
        role: ADMIN.peran,
      },
    ],
  });

  const item = await prisma.item.create({
    data: {
      judul: "Item uji milik A",
      kategori: "energi",
      deskripsi: "Data uji kepemilikan Modul 10.",
      tersedia: true,
      pemilikId: A.id,
    },
  });

  return { item };
}
