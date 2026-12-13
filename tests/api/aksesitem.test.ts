import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  revalidateTag: vi.fn(),
  revalidatePath: vi.fn(),
}));

const mockAmbilSesi = vi.fn();
vi.mock("@/lib/dal", () => ({
  ambilSesi: (...args: unknown[]) => mockAmbilSesi(...args),
}));

import { DELETE } from "@/app/api/v1/item/[id]/route";
import { GET as GET_PENGGUNA } from "@/app/api/v1/pengguna/route";
import { A, ADMIN, B, buatDataUji } from "@/tests/datauji";

let itemId = "";

beforeEach(async () => {
  vi.clearAllMocks();
  const { item } = await buatDataUji();
  itemId = String(item.id);
});

describe("matriks akses DELETE /api/v1/item/[id]", () => {
  it.each([
    { skenario: "tanpa sesi", sesi: null, statusHarapan: 401 },
    { skenario: "pengguna lain B (IDOR)", sesi: B, statusHarapan: 404 },
    { skenario: "pemilik A", sesi: A, statusHarapan: 204 },
    { skenario: "ADMIN", sesi: ADMIN, statusHarapan: 204 },
  ])("$skenario -> $statusHarapan", async ({ sesi, statusHarapan }) => {
    mockAmbilSesi.mockResolvedValue(sesi);
    const res = await DELETE(
      new Request(`http://localhost/api/v1/item/${itemId}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: itemId }) },
    );
    expect(res.status).toBe(statusHarapan);
  });
});

describe("matriks akses GET /api/v1/pengguna", () => {
  it.each([
    { skenario: "tanpa sesi", sesi: null, statusHarapan: 401 },
    { skenario: "PENGGUNA A", sesi: A, statusHarapan: 403 },
    { skenario: "ADMIN", sesi: ADMIN, statusHarapan: 200 },
  ])("$skenario -> $statusHarapan", async ({ sesi, statusHarapan }) => {
    mockAmbilSesi.mockResolvedValue(sesi);
    const res = await GET_PENGGUNA();
    expect(res.status).toBe(statusHarapan);
    if (statusHarapan === 200) {
      const body = await res.json();
      expect(body.data).toHaveLength(3);
    }
  });
});
