import { test, expect } from "@playwright/test";

test.use({ storageState: "playwright/.auth/pengguna1.json" });

test("alur inti pengguna1: melihat dasbor, menambah item, lalu menghapusnya", async ({
  page,
}) => {
  await page.goto("/dasbor");
  await expect(page.getByText("Item Uji Satu")).toBeVisible();
  await expect(page.getByText("Item Uji Dua")).toHaveCount(0);

  await page.goto("/katalog/tambah");
  await page.getByLabel("Judul").fill("Panel Mikro E2E");
  await page.getByLabel("Kategori").selectOption("energi");
  await page
    .getByLabel("Deskripsi")
    .fill("Pengujian alur end-to-end tambah dan hapus item.");
  await page.getByRole("button", { name: "Simpan" }).click();

  await expect(page.getByRole("status")).toContainText("Item tersimpan.");

  await page.goto("/dasbor");
  const barisBaru = page.locator("li", { hasText: "Panel Mikro E2E" });
  await expect(barisBaru).toBeVisible();

  await barisBaru.getByRole("button", { name: "Hapus" }).click();
  await expect(barisBaru).toHaveCount(0);

  await page.reload();
  await expect(page.locator("li", { hasText: "Panel Mikro E2E" })).toHaveCount(0);
});
