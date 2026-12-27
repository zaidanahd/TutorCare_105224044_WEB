import { beforeEach, describe, expect, it } from "vitest";
import {
  ambilItemMilik,
  buatItemMilik,
  cariItem,
  daftarItemMilik,
  hapusItemMilik,
} from "@/lib/layanan/item";
import { prisma } from "@/lib/prisma";
import { bersihkanDb, buatAkunUji, buatItemUji } from "../fixture";

const SANDI = process.env.SANDI_UJI || "SandiUji-TutorCare-2026!";

describe("integrasi DAL item & cakupan kepemilikan (PostgreSQL)", () => {
  let u1: Awaited<ReturnType<typeof buatAkunUji>>;
  let u2: Awaited<ReturnType<typeof buatAkunUji>>;
  let admin: Awaited<ReturnType<typeof buatAkunUji>>;

  beforeEach(async () => {
    await bersihkanDb();
    u1 = await buatAkunUji({ email: "u1@uji.local", sandi: SANDI, nama: "U1" });
    u2 = await buatAkunUji({ email: "u2@uji.local", sandi: SANDI, nama: "U2" });
    admin = await buatAkunUji({
      email: "admin@uji.local",
      sandi: SANDI,
      nama: "Admin",
      peran: "ADMIN",
    });
  });

  it("daftarItemMilik dan ambilItemMilik hanya mengembalikan item milik pengguna terkait", async () => {
    const itemU1 = await buatItemUji({
      pemilikId: u1.id,
      judul: "Turbin Angin U1",
      kategori: "energi",
    });
    const itemU2 = await buatItemUji({
      pemilikId: u2.id,
      judul: "Sensor Debu U2",
      kategori: "lingkungan",
    });

    const milikU1 = await daftarItemMilik(u1);
    expect(milikU1.map((i) => i.judul)).toEqual(["Turbin Angin U1"]);

    const semuaAdmin = await daftarItemMilik(admin);
    expect(semuaAdmin).toHaveLength(2);

    // IDOR read guard: u2 tidak bisa membaca item milik u1
    expect(await ambilItemMilik(u2, itemU1.id)).toBeNull();
    expect(await ambilItemMilik(u1, itemU1.id)).toMatchObject({
      id: itemU1.id,
      pemilikId: u1.id,
    });
    expect(await ambilItemMilik(admin, itemU2.id)).toMatchObject({
      id: itemU2.id,
      pemilikId: u2.id,
    });
  });

  it("hapusItemMilik menolak pengguna lain (IDOR) dan mengizinkan pemilik serta ADMIN", async () => {
    const itemU1 = await buatItemUji({
      pemilikId: u1.id,
      judul: "Solar Tracker U1",
      kategori: "kampus",
    });
    const itemU2 = await buatItemUji({
      pemilikId: u2.id,
      judul: "Biogas Mini U2",
      kategori: "energi",
    });

    // u2 mencoba menghapus itemU1 -> gagal (false) dan baris tetap ada
    expect(await hapusItemMilik(u2, itemU1.id)).toBe(false);
    expect(await prisma.item.findUnique({ where: { id: itemU1.id } })).not.toBeNull();

    // u1 menghapus miliknya sendiri -> berhasil (true)
    expect(await hapusItemMilik(u1, itemU1.id)).toBe(true);
    expect(await prisma.item.findUnique({ where: { id: itemU1.id } })).toBeNull();

    // admin dapat menghapus item milik u2 -> berhasil (true)
    expect(await hapusItemMilik(admin, itemU2.id)).toBe(true);
  });

  it("buatItemMilik menyimpan item dengan pemilikId dari objek Pengguna sesi", async () => {
    const dibuat = await buatItemMilik(u1, {
      judul: "Filter Air Kampus",
      kategori: "kampus",
      deskripsi: "Penyaring air minum siap pakai.",
      tersedia: true,
    });

    expect(dibuat.pemilikId).toBe(u1.id);
    const diDb = await prisma.item.findUnique({ where: { id: dibuat.id } });
    expect(diDb?.pemilikId).toBe(u1.id);
  });

  it("cariItem hanya menampilkan item tersedia dan cocok kata kunci (case-insensitive)", async () => {
    await buatItemUji({
      pemilikId: u1.id,
      judul: "Panel Surya Kampus",
      tersedia: true,
    });
    await buatItemUji({
      pemilikId: u2.id,
      judul: "Panel Surya Privat Rahasia",
      tersedia: false,
    });

    const hasil = await cariItem("panel surya");
    expect(hasil.map((i) => i.judul)).toEqual(["Panel Surya Kampus"]);
  });
});
