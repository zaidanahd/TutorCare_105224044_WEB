import { ambilCuaca } from "@/lib/eksternal/cuaca";

// Server Component: berjalan saat permintaan, tidak di-cache
export default async function KartuCuaca() {
  const cuaca = await ambilCuaca();
  if (!cuaca) {
    return (
      <p
        role="status"
        className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
      >
        Data suhu kampus belum tersedia. Katalog tetap dapat digunakan.
      </p>
    );
  }

  return (
    <p className="rounded border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
      Suhu di sekitar kampus: <strong>{cuaca.suhuC} &deg;C</strong>{" "}
      (data pukul {cuaca.waktu.slice(11)} WIB, sumber Open-Meteo)
    </p>
  );
}
