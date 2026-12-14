import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

const isUnder = (path: string, base: string) =>
    path === base || path.startsWith(base + "/");

// Pages anyone logged in may open
const PUBLIC_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/setup"];

/**
 * This only controls which PAGES are reachable. Real authorization happens
 * server-side in every action via requirePermission() (lib/rbac.ts) - never rely
 * on this file alone.
 */
export async function proxy(request: NextRequest) {
    const token = await getToken({
        req: request,
        secret: process.env.NEXTAUTH_SECRET,
    });

    const path = request.nextUrl.pathname;

    const isPublicPath = PUBLIC_PATHS.some((p) => isUnder(path, p));
    const isPublicApi = path.startsWith("/api/auth");
    const isSuperAdmin = token?.isSuperAdmin === true;

    if (!token && !isPublicPath && !isPublicApi) {
        const url = new URL("/login", request.url);
        url.searchParams.set("callbackUrl", path);
        return NextResponse.redirect(url);
    }

    if (token && isSuperAdmin && isUnder(path, "/dashboard")) {
        return NextResponse.redirect(new URL("/super-admin", request.url));
    }

    if (token && !isSuperAdmin && isUnder(path, "/super-admin")) {
        return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    if (token && isPublicPath && path !== "/setup") {
        return NextResponse.redirect(new URL(isSuperAdmin ? "/super-admin" : "/dashboard", request.url));
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/((?!api|_next/static|_next/image|favicon.ico|public).*)"],
};
