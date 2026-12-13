import { revalidateTag } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { ambilSesi } from "@/lib/dal";
import { hapusItemMilik } from "@/lib/layanan/item";
import { cakupanItem } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";
import { bacaId, bacaJson, galatValidasi, problem } from "@/lib/api/problem";
import { skemaItemUbah } from "@/lib/skema";

type Ctx = { params: Promise<{ id: string }> };

const belumMasuk = () =>
  problem(401, "Unauthorized", { detail: "Autentikasi diperlukan." });

const idTidakSah = () =>
  problem(400, "Bad Request", { detail: "id harus bilangan bulat positif." });

const tidakAda = (id: number) =>
  problem(404, "Not Found", { detail: `Item ${id} tidak ditemukan.` });

// P2025: rekaman yang akan diubah atau dihapus tidak ada
const rekamanTidakAda = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025";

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

// PATCH /api/v1/item/{id}: ubah sebagian field
export async function PATCH(request: Request, { params }: Ctx) {
  const p = await ambilSesi();
  if (!p) return belumMasuk();

  const id = await bacaId(params);
  if (id === null) return idTidakSah();

  const body = await bacaJson(request);
  if (!body.ok) return body.res;

  const hasil = skemaItemUbah.safeParse(body.data);
  if (!hasil.success) return galatValidasi(hasil.error);

  try {
    const item = await prisma.item.update({
      where: { id, ...cakupanItem(p) },
      data: hasil.data,
    });
    revalidateTag("item", "max");
    return Response.json(item);
  } catch (e) {
    if (rekamanTidakAda(e)) return tidakAda(id);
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
