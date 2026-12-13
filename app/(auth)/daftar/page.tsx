import type { Metadata } from "next";
import Link from "next/link";
import { FormDaftar } from "./form-daftar";

export const metadata: Metadata = { title: "Daftar | TutorCare" };

export default function HalamanDaftar() {
  return (
    <main
      id="konten"
      className="mx-auto max-w-md p-6 mt-10 bg-white rounded-2xl shadow-sm border border-slate-200"
    >
      <h1 className="text-3xl font-extrabold text-slate-900 mb-2">Daftar</h1>
      <p className="text-sm text-slate-600 mb-6">
        Buat akun TutorCare baru. Pendaftar baru otomatis mendapat peran PENGGUNA.
      </p>
      <FormDaftar />
      <p className="mt-4 text-center text-sm text-slate-600">
        Sudah punya akun?{" "}
        <Link href="/masuk" className="font-semibold text-blue-700 underline">
          Masuk di sini
        </Link>
      </p>
    </main>
  );
}
