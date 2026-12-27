import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import Bagian from "@/components/Bagian";
import DaftarItem from "@/components/DaftarItem";
import KartuCuaca from "@/components/KartuCuaca";
import { daftarItemPublik } from "@/lib/layanan/item";

export const metadata: Metadata = { title: "Katalog | TutorCare" };

async function DaftarKatalogDinamis() {
  await connection(); // render saat permintaan, bukan saat next build
  const { items, diambilPada } = await daftarItemPublik();
  const pukul = new Date(diambilPada).toLocaleTimeString("id-ID", {
    timeZone: "Asia/Jakarta",
  });

  return (
    <>
      <p className="mt-1 mb-4 text-sm text-gray-600">
        Data diambil pukul {pukul} WIB
      </p>
      <Bagian id="daftar" judul="Daftar Item">
        <DaftarItem items={items} />
      </Bagian>
    </>
  );
}

export default function HalamanKatalog() {
  return (
    <main id="konten" className="mx-auto max-w-6xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-2">
        <h1 className="text-3xl font-bold text-slate-900">Katalog</h1>
        <Link
          href="/katalog/tambah"
          className="rounded-lg bg-blue-600 px-4 py-2 font-bold text-white shadow hover:bg-blue-700 transition cursor-pointer"
        >
          + Tambah Item
        </Link>
      </div>

      <div className="mt-4 mb-6">
        <Suspense
          fallback={
            <p className="rounded border border-slate-200 p-3 text-sm text-gray-600">
              Memuat suhu kampus…
            </p>
          }
        >
          <KartuCuaca />
        </Suspense>
      </div>

      <Suspense
        fallback={
          <p className="rounded border border-slate-200 p-4 text-sm text-gray-600">
            Memuat daftar item katalog…
          </p>
        }
      >
        <DaftarKatalogDinamis />
      </Suspense>
    </main>
  );
}
