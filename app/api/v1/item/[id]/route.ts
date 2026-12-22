import { revalidateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { hapusItemMilik } from "@/lib/layanan/item";
import { catatKejadian } from "@/lib/log-keamanan";
import { cakupanItem } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { bacaId, problem } from "@/lib/api/problem";
import { KATEGORI, skemaId } from "@/lib/skema";

type Ctx = { params: Promise<{ id: string }> };

const skemaUbah = z
  .strictObject({
    judul: z
      .string()
      .trim()
      .min(3, "Judul minimal 3 karakter")
      .max(80, "Judul maksimal 80 karakter"),
    kategori: z.enum(KATEGORI, { error: "Kategori tidak dikenal" }),
    deskripsi: z.string().trim().max(500, "Deskripsi maksimal 500 karakter"),
    tersedia: z.boolean(),
  })
  .partial()
  .refine((o) => Object.keys(o).length > 0, {
    error: "Kirim minimal satu field yang diubah.",
  });

const belumMasuk = () =>
  problem(401, "Unauthorized", { detail: "Autentikasi diperlukan." });

const idTidakSah = () =>
  problem(400, "Bad Request", { detail: "id harus bilangan bulat positif." });

const tidakAda = (id: number) =>
  problem(404, "Not Found", { detail: `Item ${id} tidak ditemukan.` });

// P2002: pelanggaran unique constraint (mis. judul ganda)
const duplikatUnik = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

// GET /api/v1/item/{id}
export async function GET(_request: Request, { params }: Ctx) {
  const p = await ambilSesi();
  if (!p) return belumMasuk();

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const item = await prisma.item.findFirst({
    where: { id, ...cakupanItem(p) },
  });
  return item ? Response.json(item) : tidakAda(id);
}

// PATCH /api/v1/item/{id}: ubah sebagian field dengan otorisasi & kepemilikan
export async function PATCH(request: Request, { params }: Ctx) {
  const p = await ambilSesi();
  if (!p) return belumMasuk();

  const id = skemaId.safeParse((await params).id);
  const data = skemaUbah.safeParse(await request.json().catch(() => null));
  if (!id.success || !data.success) {
    return problem(422, "Unprocessable Content", {
      detail: "Data tidak valid.",
    });
  }

  // ADMIN boleh semua item; peran lain hanya item miliknya
  const cakupan = p.peran === "ADMIN" ? {} : { pemilikId: p.id };

  try {
    const { count } = await prisma.item.updateMany({
      where: { id: id.data, ...cakupan },
      data: data.data,
    });
    if (count === 0) {
      catatKejadian("akses_ditolak", {
        userId: p.id,
        itemId: id.data,
        rute: "PATCH /api/v1/items/[id]",
      });
      return tidakAda(id.data);
    }
    revalidateTag("item", "max");
    return Response.json({ id: id.data, ...data.data });
  } catch (e) {
    if (duplikatUnik(e)) {
      return problem(409, "Conflict", {
        detail: "Judul item sudah terdaftar.",
      });
    }
    throw e; // galat tak terduga: dicatat di log server, klien menerima 500
  }
}

// DELETE /api/v1/item/{id}
export async function DELETE(_request: Request, { params }: Ctx) {
  const p = await ambilSesi();
  if (!p) return belumMasuk();

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  // Pastikan item ada dan berada dalam cakupan kepemilikan sebelum cek relasi
  const ada = await prisma.item.findFirst({
    where: { id, ...cakupanItem(p) },
    select: { id: true },
  });
  if (!ada) return tidakAda(id);

  const jumlahUlasan = await prisma.ulasan.count({ where: { itemId: id } });
  if (jumlahUlasan > 0) {
    return problem(409, "Conflict", {
      detail: `Item ${id} masih memiliki ${jumlahUlasan} ulasan.`,
    });
  }

  const terhapus = await hapusItemMilik(p, id);
  if (!terhapus) return tidakAda(id);

  revalidateTag("item", "max");
  return new Response(null, { status: 204 });
}
