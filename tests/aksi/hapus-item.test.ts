import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

const mockAmbilSesi = vi.fn();
vi.mock("@/lib/dal", () => ({
  ambilSesi: (...args: unknown[]) => mockAmbilSesi(...args),
}));

import { hapusItem } from "@/app/dasbor/actions";
import { prisma } from "@/lib/prisma";
import { A, B, buatDataUji } from "@/tests/datauji";

let itemId = 0;

beforeEach(async () => {
  vi.clearAllMocks();
  const { item } = await buatDataUji();
  itemId = item.id;
});

describe("Server Action hapusItem", () => {
  it.each([
    ["tanpa sesi", null, "Anda harus masuk terlebih dahulu.", 1],
    ["pengguna lain B (IDOR)", B, "Item tidak ditemukan.", 1],
    ["pemilik A", A, undefined, 0],
  ])(
    "%s",
    async (_skenario, sesi, pesanHarapan, sisaBarisHarapan) => {
      mockAmbilSesi.mockResolvedValue(sesi);
      const fd = new FormData();
      fd.set("id", String(itemId));

      const hasil = await hapusItem({}, fd);
      expect(hasil.pesan).toBe(pesanHarapan);
      expect(await prisma.item.count()).toBe(sisaBarisHarapan);
    },
  );
});
