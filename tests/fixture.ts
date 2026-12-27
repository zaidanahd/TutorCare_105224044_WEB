import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Peran, Pengguna } from "@/lib/otorisasi";

export async function bersihkanDb() {
  await prisma.ulasan.deleteMany();
  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();
}

export async function buatAkunUji(opsi: {
  email: string;
  sandi: string;
  nama?: string;
  peran?: Peran;
}): Promise<Pengguna & { email: string; nama: string }> {
  const nama = opsi.nama ?? opsi.email.split("@")[0];
  const peran: Peran = opsi.peran ?? "PENGGUNA";

  const hasil = await auth.api.signUpEmail({
    body: {
      email: opsi.email,
      password: opsi.sandi,
      name: nama,
    },
  });

  if (!hasil?.user?.id) {
    throw new Error(`Gagal membuat akun uji: ${opsi.email}`);
  }

  if (peran === "ADMIN") {
    await prisma.user.update({
      where: { id: hasil.user.id },
      data: { role: "ADMIN" },
    });
  }

  return {
    id: hasil.user.id,
    peran,
    email: opsi.email,
    nama,
  };
}

export async function buatItemUji(opsi: {
  id?: number;
  pemilikId: string;
  judul: string;
  kategori?: "energi" | "lingkungan" | "kampus";
  deskripsi?: string;
  tersedia?: boolean;
}) {
  return prisma.item.create({
    data: {
      ...(opsi.id !== undefined ? { id: opsi.id } : {}),
      pemilikId: opsi.pemilikId,
      judul: opsi.judul,
      kategori: opsi.kategori ?? "energi",
      deskripsi: opsi.deskripsi ?? "Deskripsi sintetis untuk pengujian otomatis.",
      tersedia: opsi.tersedia ?? true,
    },
  });
}
