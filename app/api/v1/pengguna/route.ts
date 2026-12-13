import { problem } from "@/lib/api/problem";
import { ambilSesi } from "@/lib/dal";
import { boleh } from "@/lib/otorisasi";
import { prisma } from "@/lib/prisma";

// GET /api/v1/pengguna: hanya ADMIN
export async function GET() {
  const p = await ambilSesi();
  if (!p) {
    return problem(401, "Unauthorized", {
      detail: "Autentikasi diperlukan.",
    });
  }

  if (!boleh(p, "pengguna:lihat")) {
    return problem(403, "Forbidden", {
      detail: "Anda tidak memiliki izin untuk melihat daftar pengguna.",
    });
  }

  const data = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
    orderBy: { createdAt: "asc" },
  });

  return Response.json({ data });
}
