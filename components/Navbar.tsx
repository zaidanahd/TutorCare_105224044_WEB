'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { TombolKeluar } from '@/components/TombolKeluar';

export default function Navbar() {
  const pathname = usePathname();

  return (
    <header className="bg-white border-b-2 border-slate-200 sticky top-0 z-50 shadow-sm">
      <div className="container mx-auto px-5 flex justify-between items-center h-20">
        <Link href="/" className="flex items-center gap-3 bg-transparent border-none cursor-pointer">
          <div className="w-12 h-12 bg-gradient-to-br from-[#1f6feb] to-[#38bdf8] text-white rounded-xl flex items-center justify-center shadow-md">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 10v6M2 10l10-5 10 5-10 5z"/>
              <path d="M6 12v5c3 3 9 3 12 0v-5"/>
            </svg>
          </div>
          <div className="flex flex-col text-left">
            <span className="text-xl font-extrabold text-slate-900 leading-tight">TutorCare</span>
            <span className="text-xs text-slate-500 font-medium">Gentle & Patient Learning</span>
          </div>
        </Link>

        <nav>
          <ul className="flex items-center gap-3 sm:gap-4 list-none">
            <li>
              <Link
                href="/"
                aria-current={pathname === '/' ? 'page' : undefined}
                className={`text-sm sm:text-base font-semibold px-3 py-2 rounded-lg transition ${pathname === '/' ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Beranda
              </Link>
            </li>
            <li>
              <Link
                href="/tutors"
                aria-current={pathname.startsWith('/tutors') ? 'page' : undefined}
                className={`text-sm sm:text-base font-semibold px-3 py-2 rounded-lg transition ${pathname.startsWith('/tutors') ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Direktori Tutor
              </Link>
            </li>
            <li>
              <Link
                href="/bookings"
                aria-current={pathname === '/bookings' ? 'page' : undefined}
                className={`text-sm sm:text-base font-semibold px-3 py-2 rounded-lg transition ${pathname === '/bookings' ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Riwayat Pemesanan
              </Link>
            </li>
            <li>
              <Link
                href="/about"
                aria-current={pathname === '/about' ? 'page' : undefined}
                className={`text-sm sm:text-base font-semibold px-3 py-2 rounded-lg transition ${pathname === '/about' ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Tentang Kami
              </Link>
            </li>
            <li className="hidden md:inline-block">
              <Link
                href="/tutors/tambah"
                className="bg-[#1f6feb] text-white font-bold text-sm px-4 py-2 rounded-full shadow hover:bg-[#134db3] transition"
              >
                + Jadi Tutor
              </Link>
            </li>
            <li>
              <Link
                href="/masuk"
                aria-current={pathname === '/masuk' ? 'page' : undefined}
                className={`text-sm font-semibold px-2.5 py-2 rounded-lg transition ${pathname === '/masuk' ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Masuk
              </Link>
            </li>
            <li>
              <Link
                href="/daftar"
                aria-current={pathname === '/daftar' ? 'page' : undefined}
                className={`text-sm font-semibold px-2.5 py-2 rounded-lg transition ${pathname === '/daftar' ? 'text-[#1f6feb] bg-[#eaf2ff]' : 'text-slate-600 hover:text-[#1f6feb]'}`}
              >
                Daftar
              </Link>
            </li>
            <li>
              <TombolKeluar />
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
