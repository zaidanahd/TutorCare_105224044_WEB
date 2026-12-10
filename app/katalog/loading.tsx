export default function MemuatKatalog() {
  return (
    <main className="mx-auto max-w-6xl p-4" aria-busy="true">
      <p className="sr-only">Memuat katalog…</p>
      <div className="h-9 w-40 animate-pulse rounded bg-gray-200" />
      <ul className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {[1, 2, 3].map((n) => (
          <li key={n} className="h-36 animate-pulse rounded-lg bg-gray-100" />
        ))}
      </ul>
    </main>
  );
}
