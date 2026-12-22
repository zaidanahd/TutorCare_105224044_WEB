import type { NextRequest } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { bacaJson, galatValidasi, problem } from "@/lib/api/problem";
import { cariItem } from "@/lib/layanan/item";
import { skemaItemBaru, skemaKueriItem } from "@/lib/skema";

const skemaQ = z.string().trim().max(50, "Kata kunci maksimal 50 karakter.");

// GET /api/v1/item?halaman=1&batas=10&kategori=energi atau ?q=...
export async function GET(request: NextRequest | Request) {
  const sp = new URL(request.url).searchParams;
  const q = sp.get("q");
  if (q !== null) {
    const hasilQ = skemaQ.safeParse(q);
    if (!hasilQ.success) {
      return problem(400, "Bad Request", {
        detail: "Parameter pencarian tidak valid.",
      });
    }
    return Response.json(await cariItem(hasilQ.data));
  }

  const kueri = skemaKueriItem.safeParse(Object.fromEntries(sp));
  if (!kueri.success) {
    return problem(400, "Bad Request", {
      detail: "Parameter kueri tidak valid.",
      errors: z.flattenError(kueri.error).fieldErrors,
    });
  }

  const { halaman, batas, kategori } = kueri.data;
  const where = kategori ? { kategori } : {};

  const [data, total] = await prisma.$transaction([
    prisma.item.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (halaman - 1) * batas,
      take: batas,
    }),
    prisma.item.count({ where }),
  ]);

  return Response.json({ data, meta: { halaman, batas, total } });
}

// POST /api/v1/item (di bawah GET, berkas yang sama)
export async function POST(request: Request) {
  const body = await bacaJson(request);
  if (!body.ok) return body.res; // 400: bukan JSON

  const hasil = skemaItemBaru.safeParse(body.data);
  if (!hasil.success) return galatValidasi(hasil.error); // 422

  try {
    const item = await prisma.item.create({ data: hasil.data });
    revalidateTag("item", "max");
    return Response.json(item, {
      status: 201,
      headers: { Location: `/api/v1/item/${item.id}` },
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return problem(409, "Conflict", {
        detail: "Judul item sudah terdaftar.",
      });
    }
    throw e;
  }
}
