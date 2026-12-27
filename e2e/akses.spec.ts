import { test, expect } from "@playwright/test";

test.describe("kontrol akses & otorisasi E2E", () => {
  test("tanpa login diarahkan ke /masuk untuk halaman terlindungi", async ({
    page,
  }) => {
    await page.goto("/dasbor");
    await expect(page).toHaveURL(/\/masuk/);

    await page.goto("/katalog/tambah");
    await expect(page).toHaveURL(/\/masuk/);
  });

  test("tanpa login menerima 401 pada endpoint terproteksi", async ({
    request,
  }) => {
    const resPengguna = await request.get("/api/v1/pengguna");
    expect(resPengguna.status()).toBe(401);

    const resItem = await request.patch("/api/v1/item/9001", {
      data: { judul: "Percobaan Tanpa Sesi" },
    });
    expect(resItem.status()).toBe(401);
  });

  test("PENGGUNA ditolak 403 saat mengakses daftar pengguna", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });
    const res = await context.request.get("/api/v1/pengguna");
    expect(res.status()).toBe(403);

    const bodyText = await res.text();
    expect(bodyText).not.toContain("pengguna2@uji.local");
    await context.close();
  });

  test("IDOR: pengguna1 mendapat 404 atas item 9002 milik pengguna2", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/pengguna1.json",
    });

    const resGet = await context.request.get("/api/v1/item/9002");
    expect(resGet.status()).toBe(404);
    expect(await resGet.text()).not.toContain("Item Uji Dua");

    const resPatch = await context.request.patch("/api/v1/item/9002", {
      data: { judul: "Ubah IDOR" },
    });
    expect(resPatch.status()).toBe(404);

    const resDelete = await context.request.delete("/api/v1/item/9002");
    expect(resDelete.status()).toBe(404);

    await context.close();
  });

  test("ADMIN mendapat 200 untuk daftar pengguna dan item milik pengguna lain", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      storageState: "playwright/.auth/admin.json",
    });

    const resPengguna = await context.request.get("/api/v1/pengguna");
    expect(resPengguna.status()).toBe(200);
    const json = await resPengguna.json();
    expect(json.data.length).toBeGreaterThanOrEqual(3);

    const resItem = await context.request.get("/api/v1/item/9002");
    expect(resItem.status()).toBe(200);

    await context.close();
  });

  test("health check /api/health mengembalikan 200 ok tanpa cache", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    const json = await res.json();
    expect(json.status).toBe("ok");
  });
});
