"use client";

import { useActionState } from "react";
import { daftar } from "../actions";

export function FormDaftar() {
  const [status, aksi, pending] = useActionState(daftar, {});

  return (
    <form action={aksi} className="mx-auto max-w-sm space-y-4">
      <div>
        <label htmlFor="name" className="block font-medium text-slate-700 mb-1">
          Nama lengkap
        </label>
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          minLength={2}
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
      </div>

      <div>
        <label htmlFor="email" className="block font-medium text-slate-700 mb-1">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
      </div>

      <div>
        <label htmlFor="password" className="block font-medium text-slate-700 mb-1">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={128}
          required
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-blue-700 px-4 py-2.5 font-semibold text-white hover:bg-blue-800 disabled:opacity-60 transition cursor-pointer"
      >
        {pending ? "Memproses..." : "Daftar"}
      </button>

      <p aria-live="polite" className="text-sm font-medium text-red-700">
        {status.pesan}
      </p>
    </form>
  );
}
