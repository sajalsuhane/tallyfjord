import { type NextRequest, NextResponse } from "next/server";

// One local database per server. Refuse external hosts and cross-site mutations.
export function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host) ||
      (origin && origin !== "http://" + host && origin !== "https://" + host) ||
      (request.headers.get("sec-fetch-site") === "cross-site" && (request.method !== "GET" || request.nextUrl.pathname.startsWith("/api/")))) {
    return new NextResponse("Open Tallyfjord on this computer using the local address.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/((?!_next/static|_next/image|icon.svg).*)"] };
