import { describe, it, expect } from "vitest";
import { boleh, cakupanItem, type Pengguna } from "./otorisasi";

const pengguna: Pengguna = { id: "u-pengguna", peran: "PENGGUNA" };
const admin: Pengguna = { id: "u-admin", peran: "ADMIN" };

describe("matriks otorisasi (deny-by-default)", () => {
  it("mengizinkan PENGGUNA hanya untuk item:buat", () => {
    expect(boleh(pengguna, "item:buat")).toBe(true);
    expect(boleh(pengguna, "item:kelola-semua")).toBe(false);
    expect(boleh(pengguna, "pengguna:lihat")).toBe(false);
    expect(boleh(pengguna, "pengguna:ubah-peran")).toBe(false);
  });

  it("mengizinkan ADMIN untuk seluruh izin", () => {
    expect(boleh(admin, "item:buat")).toBe(true);
    expect(boleh(admin, "item:kelola-semua")).toBe(true);
    expect(boleh(admin, "pengguna:lihat")).toBe(true);
    expect(boleh(admin, "pengguna:ubah-peran")).toBe(true);
  });

  it("menetapkan cakupanItem sesuai kepemilikan vs admin", () => {
    expect(cakupanItem(pengguna)).toEqual({ pemilikId: "u-pengguna" });
    expect(cakupanItem(admin)).toEqual({});
  });
});
