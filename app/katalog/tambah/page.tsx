import type { Metadata } from "next";
import { Suspense } from "react";
import FormItem from "@/components/FormItem";
import { sesiWajib } from "@/lib/dal";
import { TombolKeluar } from "@/components/TombolKeluar";

export const metadata: Metadata = { title: "Tambah Item | TutorCare" };

async function PenjagaSesi() {
  await sesiWajib();
  return <FormItem />;
}

export default function HalamanTambahItem() {
  return (
    <main
      id="konten"
      className="mx-auto max-w-2xl p-6 mt-8 bg-white rounded-2xl shadow-sm border border-slate-200"
    >
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Tambah Item Baru</h1>
        <TombolKeluar />
      </div>
      <Suspense fallback={<p className="text-slate-600">Memeriksa sesi...</p>}>
        <PenjagaSesi />
      </Suspense>
    </main>
  );
}
