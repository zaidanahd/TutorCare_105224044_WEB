import { beforeEach, describe, expect, it, vi } from "vitest";
import { ambilSesi } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { PATCH } from "@/app/api/v1/item/[id]/route";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
}));
vi.mock("@/lib/dal", () => ({
  ambilSesi: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    item: {
      updateMany: vi.fn(),
    },
  },
}));

const ubah = (id: string) =>
  PATCH(
    new Request(`http://localhost/api/v1/item/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Judul baru" }),
    }),
    { params: Promise.resolve({ id }) },
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("PATCH /api/v1/item/[id] — otorisasi & IDOR", () => {
  it("tanpa sesi menghasilkan 401", async () => {
    vi.mocked(ambilSesi).mockResolvedValue(null);
    expect((await ubah("9")).status).toBe(401);
    expect(prisma.item.updateMany).not.toHaveBeenCalled();
  });

  it("pengguna biasa (Budi) mengubah item milik Ani menghasilkan 404 dengan filter pemilikId", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-budi", peran: "PENGGUNA" });
    vi.mocked(prisma.item.updateMany).mockResolvedValue({ count: 0 });

    expect((await ubah("9")).status).toBe(404);
    expect(prisma.item.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 9, pemilikId: "u-budi" },
      }),
    );
  });

  it("ADMIN mengubah item milik Ani berhasil (200) tanpa pembatasan pemilikId", async () => {
    vi.mocked(ambilSesi).mockResolvedValue({ id: "u-admin", peran: "ADMIN" });
    vi.mocked(prisma.item.updateMany).mockResolvedValue({ count: 1 });

    const res = await ubah("9");
    expect(res.status).toBe(200);
    expect(prisma.item.updateMany).toHaveBeenCalledWith({
      where: { id: 9 },
      data: { judul: "Judul baru" },
    });
  });
});
