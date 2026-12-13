import { Suspense } from "react";
import Link from "next/link";
import { sesiWajib } from "@/lib/dal";
import { daftarItemMilik } from "@/lib/layanan/item";
import { FormHapusItem } from "./form-hapus-item";

export const metadata = { title: "Dasbor | TutorCare" };

export default function HalamanDasbor() {
  return (
    <main id="konten" className="mx-auto max-w-6xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-slate-900">Item Saya</h1>
        <div className="flex items-center gap-4">
          <Link
            href="/katalog/tambah"
            className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
          >
            + Tambah Item
          </Link>
          <Link
            href="/katalog"
            className="text-sm font-semibold text-blue-700 hover:underline"
          >
            Lihat Katalog Publik &rarr;
          </Link>
        </div>
      </div>
      <Suspense
        fallback={<p className="mt-4 text-slate-600">Memuat item Anda...</p>}
      >
        <DaftarMilik />
      </Suspense>
    </main>
  );
}

async function DaftarMilik() {
  const p = await sesiWajib(); // tanpa sesi: ke /masuk
  const items = await daftarItemMilik(p); // ADMIN melihat semua item
  if (items.length === 0) {
    return <p className="mt-4 text-slate-600">Belum ada item.</p>;
  }
  return (
    <ul className="mt-4 space-y-2">
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-3"
        >
          <div>
            <span className="font-semibold text-slate-900">{item.judul}</span>
            <span className="ml-2 text-xs uppercase text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
              {item.kategori}
            </span>
          </div>
          <FormHapusItem id={item.id} />
        </li>
      ))}
    </ul>
  );
}
