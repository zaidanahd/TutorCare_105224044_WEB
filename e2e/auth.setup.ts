import { test as setup, expect } from "@playwright/test";
import path from "node:path";

const SANDI = process.env.SANDI_UJI || "SandiUji-TutorCare-2026!";

const AKUN = [
  { email: "pengguna1@uji.local", file: "playwright/.auth/pengguna1.json" },
  { email: "pengguna2@uji.local", file: "playwright/.auth/pengguna2.json" },
  { email: "admin@uji.local", file: "playwright/.auth/admin.json" },
];

setup("masuk sebagai 3 akun uji dan simpan storageState", async ({ browser }) => {
  for (const a of AKUN) {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/masuk");
    await page.getByLabel("Email").fill(a.email);
    await page.getByLabel("Kata sandi").fill(SANDI);
    await page.getByRole("button", { name: "Masuk" }).click();
    await expect(page).toHaveURL(/\/dasbor/);

    await context.storageState({ path: path.resolve(a.file) });
    await context.close();
  }
});
