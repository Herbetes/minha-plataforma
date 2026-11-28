import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  // Tudo, menos assets estáticos, imagens e rotas públicas de diagnóstico (/api/health, /api/versao).
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/health|api/versao|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
