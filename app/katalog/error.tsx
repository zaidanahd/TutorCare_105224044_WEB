"use client"; // batas galat wajib Client Component

import { useEffect } from "react";

export default function GalatKatalog({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error("galat katalog", error.digest);
  }, [error]);

  return (
    <main className="mx-auto max-w-6xl p-4" role="alert">
      <h1 className="text-2xl font-bold text-slate-900">Katalog gagal dimuat</h1>
      <p className="mt-2 text-slate-600">
        Periksa koneksi Anda, lalu coba lagi.
      </p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-4 rounded bg-blue-700 px-4 py-2 text-white hover:bg-blue-800 transition cursor-pointer"
      >
        Coba lagi
      </button>
    </main>
  );
}
