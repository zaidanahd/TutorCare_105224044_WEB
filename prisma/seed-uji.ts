import "dotenv/config";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

const urlDb = process.env.DATABASE_URL ?? "";
if (!urlDb.includes("_uji")) {
  throw new Error(
    "Tolak seed-uji: DATABASE_URL harus menunjuk ke basis data uji (*_uji).",
  );
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: urlDb }),
});

const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: {
        type: ["PENGGUNA", "ADMIN"],
        required: false,
        defaultValue: "PENGGUNA",
        input: false,
      },
    },
  },
});

const SANDI = process.env.SANDI_UJI || "SandiUji-TutorCare-2026!";

async function main() {
  await prisma.ulasan.deleteMany();
  await prisma.item.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verification.deleteMany();
  await prisma.user.deleteMany();

  const p1 = await auth.api.signUpEmail({
    body: { email: "pengguna1@uji.local", password: SANDI, name: "Pengguna Satu" },
  });
  const p2 = await auth.api.signUpEmail({
    body: { email: "pengguna2@uji.local", password: SANDI, name: "Pengguna Dua" },
  });
  const adm = await auth.api.signUpEmail({
    body: { email: "admin@uji.local", password: SANDI, name: "Admin Uji" },
  });

  await prisma.user.update({
    where: { id: adm.user.id },
    data: { role: "ADMIN" },
  });

  await prisma.item.createMany({
    data: [
      {
        id: 9001,
        judul: "Item Uji Satu",
        kategori: "energi",
        deskripsi: "Item sintetis milik pengguna1 untuk pengujian E2E.",
        tersedia: true,
        pemilikId: p1.user.id,
      },
      {
        id: 9002,
        judul: "Item Uji Dua",
        kategori: "lingkungan",
        deskripsi: "Item sintetis milik pengguna2 untuk pengujian IDOR E2E.",
        tersedia: false,
        pemilikId: p2.user.id,
      },
    ],
  });

  // Sinkronkan sequence autoincrement agar insert baru tidak bertabrakan dengan id 9001/9002
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"Item"', 'id'), GREATEST((SELECT COALESCE(MAX(id), 1) FROM "Item"), 9002))`,
  );

  console.log("Seed basis data uji selesai: 3 akun & 2 item sintetis (9001, 9002).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
