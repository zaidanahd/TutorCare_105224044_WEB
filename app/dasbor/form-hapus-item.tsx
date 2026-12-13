"use client";

import { useActionState } from "react";
import { hapusItem, type StatusHapus } from "@/app/dasbor/actions";

const awal: StatusHapus = {};

export function FormHapusItem({ id }: { id: number }) {
  const [status, aksi, pending] = useActionState(hapusItem, awal);

  return (
    <form action={aksi} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {status.pesan && (
        <span role="status" aria-live="polite" className="text-xs text-red-600">
          {status.pesan}
        </span>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg border border-red-200 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50 cursor-pointer"
      >
        {pending ? "Menghapus..." : "Hapus"}
      </button>
    </form>
  );
}
