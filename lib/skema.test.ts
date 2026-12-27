import { describe, it, expect } from "vitest";
import { skemaId, skemaItemBaru, skemaItemUbah } from "./skema";

describe("skemaItemBaru", () => {
  it("menerima payload sah dan memangkas spasi", () => {
    const res = skemaItemBaru.safeParse({
      judul: "  Panel Surya Mini  ",
      kategori: "energi",
      deskripsi: "  Cocok untuk praktik laboratorium.  ",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.judul).toBe("Panel Surya Mini");
      expect(res.data.tersedia).toBe(true);
    }
  });

  it("menerima panjang judul batas bawah (3) dan atas (80)", () => {
    expect(
      skemaItemBaru.safeParse({
        judul: "abc",
        kategori: "kampus",
        deskripsi: "",
      }).success,
    ).toBe(true);

    expect(
      skemaItemBaru.safeParse({
        judul: "x".repeat(80),
        kategori: "lingkungan",
        deskripsi: "d".repeat(500),
      }).success,
    ).toBe(true);
  });

  it("menolak judul kurang dari 3 atau lebih dari 80 karakter", () => {
    expect(
      skemaItemBaru.safeParse({
        judul: "ab",
        kategori: "energi",
        deskripsi: "Deskripsi cukup",
      }).success,
    ).toBe(false);

    expect(
      skemaItemBaru.safeParse({
        judul: "x".repeat(81),
        kategori: "energi",
        deskripsi: "Deskripsi cukup",
      }).success,
    ).toBe(false);
  });

  it("menolak kategori di luar enum", () => {
    const res = skemaItemBaru.safeParse({
      judul: "Sensor Udara",
      kategori: "elektronik",
      deskripsi: "Deskripsi cukup",
    });
    expect(res.success).toBe(false);
  });

  it("menolak field tambahan seperti pemilikId (z.strictObject)", () => {
    const res = skemaItemBaru.safeParse({
      judul: "Sensor Udara",
      kategori: "lingkungan",
      deskripsi: "Deskripsi cukup",
      pemilikId: "user-lain",
    });
    expect(res.success).toBe(false);
  });
});

describe("skemaItemUbah & skemaId", () => {
  it("menolak objek kosong dan field tambahan pada skemaItemUbah", () => {
    expect(skemaItemUbah.safeParse({}).success).toBe(false);
    expect(
      skemaItemUbah.safeParse({ judul: "Baru", pemilikId: "u-2" }).success,
    ).toBe(false);
    expect(skemaItemUbah.safeParse({ tersedia: false }).success).toBe(true);
  });

  it("memvalidasi id bilangan bulat positif", () => {
    expect(skemaId.safeParse("12").success).toBe(true);
    expect(skemaId.safeParse(0).success).toBe(false);
    expect(skemaId.safeParse(-5).success).toBe(false);
    expect(skemaId.safeParse("abc").success).toBe(false);
  });
});
