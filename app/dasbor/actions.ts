"use server";

import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { buatItemMilik, hapusItemMilik } from "@/lib/layanan/item";
import { boleh } from "@/lib/otorisasi";
import { skemaId, skemaItem } from "@/lib/skema";
import type { StatusForm } from "@/lib/status-form";

export type StatusHapus = { pesan?: string };

export async function buatItem(
  _prev: StatusForm,
  formData: FormData,
): Promise<StatusForm> {
  const mentah = Object.fromEntries(formData);
  const nilai = {
    judul: String(mentah.judul ?? ""),
    kategori: String(mentah.kategori ?? ""),
    deskripsi: String(mentah.deskripsi ?? ""),
  };

  const p = await ambilSesi();
  if (!p) {
    return { pesan: "Anda harus masuk terlebih dahulu.", nilai };
  }
  if (!boleh(p, "item:buat")) {
    return { pesan: "Anda tidak memiliki izin untuk membuat item.", nilai };
  }

  // skemaItem hanya menerima field item dan otomatis membuang pemilikId
  const hasil = skemaItem.safeParse({
    judul: mentah.judul,
    kategori: mentah.kategori,
    deskripsi: mentah.deskripsi,
    tersedia: formData.get("tersedia") === "on",
  });
  if (!hasil.success) {
    return {
      galat: z.flattenError(hasil.error).fieldErrors,
      nilai,
    };
  }

  try {
    await buatItemMilik(p, hasil.data);
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return { galat: { judul: ["Judul item sudah terdaftar"] }, nilai };
    }
    throw e;
  }

  revalidatePath("/dasbor");
  revalidatePath("/katalog");
  revalidateTag("item", "max");
  return { pesan: "Item tersimpan." };
}

export async function hapusItem(
  _prev: StatusHapus,
  formData: FormData,
): Promise<StatusHapus> {
  const p = await ambilSesi();
  if (!p) {
    return { pesan: "Anda harus masuk terlebih dahulu." };
  }

  const hasilId = skemaId.safeParse(formData.get("id"));
  if (!hasilId.success) {
    return { pesan: "ID item tidak valid." };
  }

  try {
    const terhapus = await hapusItemMilik(p, hasilId.data);
    if (!terhapus) {
      return { pesan: "Item tidak ditemukan." };
    }
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2003"
    ) {
      return { pesan: "Item masih memiliki ulasan terkait." };
    }
    throw e;
  }

  revalidatePath("/dasbor");
  revalidatePath("/katalog");
  revalidateTag("item", "max");
  return {};
}
