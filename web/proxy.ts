import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// Signed-in students opening the landing page go straight to a new chat,
// and signed-out visitors of the app go to sign-in.
// This only checks that a session cookie exists; real access checks happen on the server.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasCookie = getSessionCookie(request) !== null;

  if (pathname === "/") {
    return hasCookie
      ? NextResponse.redirect(new URL("/chat", request.url))
      : NextResponse.next();
  }

  if (!hasCookie) {
    const signIn = new URL("/sign-in", request.url);
    signIn.searchParams.set("next", pathname);
    return NextResponse.redirect(signIn);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/chat/:path*"],
};
