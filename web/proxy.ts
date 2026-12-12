import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED_PREFIXES = ["/chat", "/assignments", "/templates", "/settings"];
const AUTH_PAGES = ["/sign-in", "/sign-up"];

// Fast cookie-based redirects for UX; real auth checks happen in server APIs and layouts
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(getSessionCookie(request));

  if (pathname === "/" && hasSession) {
    return NextResponse.redirect(new URL("/chat", request.url));
  }

  if (AUTH_PAGES.some((p) => pathname.startsWith(p)) && hasSession) {
    return NextResponse.redirect(new URL("/chat", request.url));
  }

  if (PROTECTED_PREFIXES.some((p) => pathname.startsWith(p)) && !hasSession) {
    const next = encodeURIComponent(pathname);
    return NextResponse.redirect(new URL(`/sign-in?next=${next}`, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/sign-in",
    "/sign-up",
    "/chat/:path*",
    "/assignments/:path*",
    "/templates/:path*",
    "/settings/:path*",
  ],
};
