import { keluar } from "@/app/(auth)/actions";

export function TombolKeluar() {
  return (
    <form action={keluar}>
      <button
        type="submit"
        className="text-sm font-semibold text-red-700 underline hover:text-red-900 cursor-pointer"
      >
        Keluar
      </button>
    </form>
  );
}
