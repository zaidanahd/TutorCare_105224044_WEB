import { afterAll, vi } from "vitest";
import { prisma } from "@/lib/prisma";

// server-only melempar galat di luar bundler Next.js; mock agar modul server dapat diuji
vi.mock("server-only", () => ({}));

const urlDb = process.env.DATABASE_URL ?? "";
if (!urlDb.includes("_uji")) {
  throw new Error(
    `Tolak menjalankan uji integrasi: DATABASE_URL tidak mengarah ke basis data uji (*_uji). Nilai saat ini: ${urlDb.replace(/:\/\/[^@]+@/, "://***:***@")}`,
  );
}

afterAll(async () => {
  await prisma.$disconnect();
});
