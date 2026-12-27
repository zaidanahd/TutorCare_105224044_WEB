import { beforeEach, describe, it, expect, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

const {
  mockAmbilSesi,
  mockBuatItemMilik,
  mockHapusItemMilik,
  mockRevalidatePath,
  mockRevalidateTag,
} = vi.hoisted(() => ({
  mockAmbilSesi: vi.fn(),
  mockBuatItemMilik: vi.fn(),
  mockHapusItemMilik: vi.fn(),
  mockRevalidatePath: vi.fn(),
  mockRevalidateTag: vi.fn(),
}));

vi.mock("@/lib/dal", () => ({
  ambilSesi: mockAmbilSesi,
}));

vi.mock("@/lib/layanan/item", () => ({
  buatItemMilik: mockBuatItemMilik,
  hapusItemMilik: mockHapusItemMilik,
}));

vi.mock("next/cache", () => ({
  revalidatePath: mockRevalidatePath,
  revalidateTag: mockRevalidateTag,
}));

import { buatItem, hapusItem } from "./actions";

function buatFormData(isi: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(isi)) {
    fd.set(k, v);
  }
  return fd;
}

describe("Server Action app/dasbor/actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("buatItem menolak permintaan tanpa sesi tanpa memanggil layanan DB", async () => {
    mockAmbilSesi.mockResolvedValue(null);

    const hasil = await buatItem(
      {},
      buatFormData({
        judul: "Sensor Air",
        kategori: "lingkungan",
        deskripsi: "Pengukur kualitas air bersih",
      }),
    );

    expect(hasil.pesan).toBe("Anda harus masuk terlebih dahulu.");
    expect(mockBuatItemMilik).not.toHaveBeenCalled();
  });

  it("buatItem mengabaikan pemilikId dari FormData dan memakai sesi", async () => {
    const sesiPengguna = { id: "u-asli", peran: "PENGGUNA" as const };
    mockAmbilSesi.mockResolvedValue(sesiPengguna);
    mockBuatItemMilik.mockResolvedValue({ id: 10 });

    const hasil = await buatItem(
      {},
      buatFormData({
        judul: "Komposter Kampus",
        kategori: "kampus",
        deskripsi: "Unit pengolah sampah organik",
        tersedia: "on",
        pemilikId: "u-korban-spoof",
      }),
    );

    expect(hasil).toEqual({ pesan: "Item tersimpan." });
    expect(mockBuatItemMilik).toHaveBeenCalledTimes(1);
    expect(mockBuatItemMilik).toHaveBeenCalledWith(sesiPengguna, {
      judul: "Komposter Kampus",
      kategori: "kampus",
      deskripsi: "Unit pengolah sampah organik",
      tersedia: true,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith("/dasbor");
  });

  it("buatItem mengembalikan galat validasi jika judul terlalu pendek", async () => {
    mockAmbilSesi.mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });

    const hasil = await buatItem(
      {},
      buatFormData({
        judul: "ab",
        kategori: "energi",
        deskripsi: "Deskripsi valid minimal",
      }),
    );

    expect(hasil.galat?.judul).toBeDefined();
    expect(mockBuatItemMilik).not.toHaveBeenCalled();
  });

  it("hapusItem menolak pengguna tanpa sesi dan menolak objek bukan miliknya", async () => {
    mockAmbilSesi.mockResolvedValue(null);
    const tanpaSesi = await hapusItem({}, buatFormData({ id: "99" }));
    expect(tanpaSesi.pesan).toBe("Anda harus masuk terlebih dahulu.");

    mockAmbilSesi.mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });
    mockHapusItemMilik.mockResolvedValue(false);
    const bukanMilik = await hapusItem({}, buatFormData({ id: "99" }));
    expect(bukanMilik.pesan).toBe("Item tidak ditemukan.");
  });

  it("hapusItem menghapus item milik sendiri dan memanggil revalidatePath", async () => {
    const sesi = { id: "u-1", peran: "PENGGUNA" as const };
    mockAmbilSesi.mockResolvedValue(sesi);
    mockHapusItemMilik.mockResolvedValue(true);

    const hasil = await hapusItem({}, buatFormData({ id: "42" }));

    expect(hasil).toEqual({});
    expect(mockHapusItemMilik).toHaveBeenCalledWith(sesi, 42);
    expect(mockRevalidatePath).toHaveBeenCalledWith("/dasbor");
  });

  it("buatItem menangani peran tanpa izin dan konflik judul unik (P2002)", async () => {
    mockAmbilSesi.mockResolvedValue({
      id: "u-tamu",
      peran: "TAMU" as never,
    });
    const ditolakPeran = await buatItem(
      {},
      buatFormData({
        judul: "Sensor Air",
        kategori: "lingkungan",
        deskripsi: "Pengukur kualitas air bersih",
      }),
    );
    expect(ditolakPeran.pesan).toBe(
      "Anda tidak memiliki izin untuk membuat item.",
    );

    mockAmbilSesi.mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });
    mockBuatItemMilik.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint", {
        code: "P2002",
        clientVersion: "7.10.1",
      }),
    );
    const duplikat = await buatItem(
      {},
      buatFormData({
        judul: "Sensor Air",
        kategori: "lingkungan",
        deskripsi: "Pengukur kualitas air bersih",
      }),
    );
    expect(duplikat.galat?.judul).toEqual(["Judul item sudah terdaftar"]);
  });

  it("hapusItem menangani id tidak valid dan relasi ulasan (P2003)", async () => {
    mockAmbilSesi.mockResolvedValue({ id: "u-1", peran: "PENGGUNA" });

    const idSalah = await hapusItem({}, buatFormData({ id: "bukan-angka" }));
    expect(idSalah.pesan).toBe("ID item tidak valid.");

    mockHapusItemMilik.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("FK constraint", {
        code: "P2003",
        clientVersion: "7.10.1",
      }),
    );
    const masihAdaUlasan = await hapusItem({}, buatFormData({ id: "12" }));
    expect(masihAdaUlasan.pesan).toBe("Item masih memiliki ulasan terkait.");
  });
});
