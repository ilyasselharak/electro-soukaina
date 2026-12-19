import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";
import {
  convexAuthNextjsMiddleware,
  createRouteMatcher,
  nextjsMiddlewareRedirect,
} from "@convex-dev/auth/nextjs/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createIntlMiddleware(routing);

const isAuthRoute = createRouteMatcher(["/admin(.*)", "/api(.*)"]);
const isAdminPublicRoute = createRouteMatcher(["/admin/login", "/admin/forgot-password"]);

/** Admin pages and the auth API, with the admin session kept in cookies. */
async function adminProxy(request: NextRequest, event: NextFetchEvent) {
  let redirect: Response | undefined;

  const response = await convexAuthNextjsMiddleware(
    async (req, { convexAuth }) => {
      const { pathname } = req.nextUrl;
      // Auth API proxy is handled by convexAuthNextjsMiddleware itself.
      if (pathname.startsWith("/api")) return;

      const authenticated = await convexAuth.isAuthenticated();
      if (isAdminPublicRoute(req)) {
        if (authenticated) redirect = nextjsMiddlewareRedirect(req, "/admin");
      } else if (!authenticated) {
        redirect = nextjsMiddlewareRedirect(req, `/admin/login?next=${encodeURIComponent(pathname)}`);
      }
      // Role checks happen in Convex on every admin query/mutation.
      return redirect;
    },
    { cookieConfig: { maxAge: 60 * 60 * 24 * 30 } },
  )(request, event);

  // When it refreshes or clears the session, Convex Auth replaces our response
  // with NextResponse.next(), losing the redirect: keep it, with its cookies.
  if (redirect && response && response !== redirect) {
    for (const cookie of response.headers.getSetCookie()) redirect.headers.append("set-cookie", cookie);
    return redirect;
  }
  return response;
}

type Redirect = { from: string; to: string; code: number };
let cache: { at: number; map: Map<string, Redirect> } | null = null;

/** Redirects managed in Admin → Redirections, refreshed every minute. A backend problem never blocks the site. */
async function findRedirect(pathname: string) {
  if (!cache || Date.now() - cache.at > 60_000) {
    const previous = cache?.map ?? new Map<string, Redirect>();
    cache = { at: Date.now(), map: previous };
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_CONVEX_URL}/api/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: "seoTools:activeRedirects", args: {}, format: "json" }),
        signal: AbortSignal.timeout(2000),
      });
      const data = (await res.json()) as { status: string; value: Redirect[] };
      if (data.status === "success") cache.map = new Map(data.value.map((r) => [r.from, r]));
    } catch { /* keep the previous list */ }
  }
  return cache.map.get(decodeURI(pathname).replace(/\/+$/, "") || "/");
}

export default async function proxy(request: NextRequest, event: NextFetchEvent) {
  if (!isAuthRoute(request)) {
    const hit = await findRedirect(request.nextUrl.pathname);
    if (hit) return NextResponse.redirect(new URL(hit.to, request.url), hit.code);
    // Any path without a language (the bare root included) goes to French, no
    // language detection: a permanent 308 instead of next-intl's temporary 307,
    // so search engines keep the /fr address. The query string is kept.
    const { pathname } = request.nextUrl;
    if (!routing.locales.some((l) => pathname === `/${l}` || pathname.startsWith(`/${l}/`))) {
      const target = request.nextUrl.clone();
      target.pathname = pathname === "/" ? `/${routing.defaultLocale}` : `/${routing.defaultLocale}${pathname}`;
      return NextResponse.redirect(target, 308);
    }
  }
  // The storefront keeps customer sessions in the browser, not in cookies, so
  // it only needs language routing.
  return isAuthRoute(request) ? adminProxy(request, event) : intlMiddleware(request);
}

export const config = {
  // Everything except Next internals, metadata routes and static files.
  matcher: ["/((?!_next|photos/|_vercel|sitemap.xml|robots.txt|manifest.webmanifest|.*\\..*).*)", "/api/auth"],
};
