import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  cacheLife: vi.fn(),
  cacheTag: vi.fn(),
}));

const mockAmbilSesi = vi.fn();
vi.mock("@/lib/dal", () => ({
  ambilSesi: (...args: unknown[]) => mockAmbilSesi(...args),
}));

import { revalidateTag } from "next/cache";
import { DELETE, GET, PATCH } from "@/app/api/v1/item/[id]/route";
import { GET as GET_ULASAN } from "@/app/api/v1/item/[id]/ulasan/route";
import { prisma } from "@/lib/prisma";

const req = (id: string, init?: RequestInit) =>
  new Request(`http://localhost/api/v1/item/${id}`, init);
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const jsonPatch = (body: unknown): RequestInit => ({
  method: "PATCH",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

let id = "";

beforeEach(async () => {
  vi.clearAllMocks();
  mockAmbilSesi.mockResolvedValue({ id: "admin-uji", peran: "ADMIN" });

  await prisma.ulasan.deleteMany();
  await prisma.item.deleteMany();
  const item = await prisma.item.create({
    data: {
      judul: "Lampu koridor",
      kategori: "kampus",
      deskripsi: "Data uji sintetis.",
      tersedia: true,
    },
  });
  id = String(item.id);
});

describe("/api/v1/item/{id} dan /ulasan", () => {
  it("mengembalikan 401 bila belum masuk", async () => {
    mockAmbilSesi.mockResolvedValue(null);
    expect((await GET(req(id), ctx(id))).status).toBe(401);
    expect((await PATCH(req(id, jsonPatch({ tersedia: false })), ctx(id))).status).toBe(401);
    expect((await DELETE(req(id, { method: "DELETE" }), ctx(id))).status).toBe(401);
  });

  it("mengembalikan 404 bila pengguna biasa mengakses item bukan miliknya", async () => {
    mockAmbilSesi.mockResolvedValue({ id: "pengguna-lain", peran: "PENGGUNA" });
    expect((await GET(req(id), ctx(id))).status).toBe(404);
    expect((await PATCH(req(id, jsonPatch({ tersedia: false })), ctx(id))).status).toBe(404);
    expect((await DELETE(req(id, { method: "DELETE" }), ctx(id))).status).toBe(404);
  });

  it("GET 200 untuk item yang ada", async () => {
    const res = await GET(req(id), ctx(id));
    expect(res.status).toBe(200);
    expect((await res.json()).judul).toBe("Lampu koridor");
  });

  it("GET 400 untuk id tidak valid", async () => {
    const res = await GET(req("abc"), ctx("abc"));
    expect(res.status).toBe(400);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("GET 404 untuk item yang tidak ada", async () => {
    const res = await GET(req("999999"), ctx("999999"));
    expect(res.status).toBe(404);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
  });

  it("PATCH 200 memperbarui sebagian field dan memanggil revalidateTag", async () => {
    const res = await PATCH(req(id, jsonPatch({ tersedia: false })), ctx(id));
    expect(res.status).toBe(200);
    expect((await res.json()).tersedia).toBe(false);
    expect(revalidateTag).toHaveBeenCalledWith("item", "max");
  });

  it("PATCH 422 untuk judul kosong tanpa memanggil revalidateTag", async () => {
    const res = await PATCH(req(id, jsonPatch({ judul: "" })), ctx(id));
    expect(res.status).toBe(422);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("DELETE 204 lalu GET 404 dan DELETE ulang 404", async () => {
    const resDel = await DELETE(req(id, { method: "DELETE" }), ctx(id));
    expect(resDel.status).toBe(204);
    expect(revalidateTag).toHaveBeenCalledWith("item", "max");

    expect((await GET(req(id), ctx(id))).status).toBe(404);
    expect((await DELETE(req(id, { method: "DELETE" }), ctx(id))).status).toBe(
      404,
    );
  });

  it("DELETE 409 bila item masih memiliki relasi ulasan", async () => {
    await prisma.ulasan.create({
      data: {
        itemId: Number(id),
        nama: "Siswa Uji",
        nilai: 5,
        komentar: "Materi sangat jelas dan bermanfaat.",
      },
    });
    const res = await DELETE(req(id, { method: "DELETE" }), ctx(id));
    expect(res.status).toBe(409);
    expect(res.headers.get("Content-Type")).toContain("application/problem+json");
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("GET /api/v1/item/{id}/ulasan 200 untuk item ada dan 404 bila tidak ada", async () => {
    await prisma.ulasan.create({
      data: {
        itemId: Number(id),
        nama: "Siswa Uji",
        nilai: 4,
        komentar: "Bagus untuk latihan mandiri.",
      },
    });
    const res200 = await GET_ULASAN(req(`${id}/ulasan`), ctx(id));
    expect(res200.status).toBe(200);
    expect((await res200.json()).data).toHaveLength(1);

    const res404 = await GET_ULASAN(req("999999/ulasan"), ctx("999999"));
    expect(res404.status).toBe(404);
  });
});
