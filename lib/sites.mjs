// Host routing for the three sites served by one Worker.
//
// allengillon.com   music and professional work (main)
// kidsbooks4u.com   Stories, plays, textbooks and Timeless Duo (other)
// annsartroom.com   Ann's Art Room: paintings and delivery (art)
//
// The "other" key dates from when that site was other.allengillon.com. That
// host now only redirects (HOST_ALIASES).
//
// resolveRequest() is the single source of truth for redirects and rewrites.
// proxy.ts calls it on every non-asset request; tests/sites.test.mjs covers it.
// It has no imports so it runs unchanged in Node tests, the Vite dev server
// and the Cloudflare Worker.

export const SITES = {
  main: {
    key: "main",
    host: "allengillon.com",
    origin: "https://allengillon.com",
    devHost: "localhost",
    name: "Allen Gillon",
  },
  other: {
    key: "other",
    host: "kidsbooks4u.com",
    origin: "https://kidsbooks4u.com",
    devHost: "other.localhost",
    name: "Kids Books 4 U",
  },
  art: {
    key: "art",
    host: "annsartroom.com",
    origin: "https://annsartroom.com",
    devHost: "art.localhost",
    name: "Ann's Art Room",
  },
};

// Hosts that only redirect, and the site each belongs to. Paths another site
// owns still go straight there: other.allengillon.com/anns-art/x is one 301
// to annsartroom.com/anns-art/x.
export const HOST_ALIASES = {
  "www.allengillon.com": "main",
  "www.kidsbooks4u.com": "other",
  "www.annsartroom.com": "art",
  "other.allengillon.com": "other",
};

/** A known site key, or main. */
export function siteKey(site) {
  return Object.hasOwn(SITES, site) ? site : "main";
}

// Path prefixes owned by one site. Anything not listed (/, /comments, /api,
// /robots.txt, /sitemap.xml, icons) is served on every host.
export const ROUTE_OWNER = {
  "/hire": "main",
  "/music": "main",
  "/reviews": "main",
  "/shows": "main",
  "/privacy": "main",
  "/terms": "main",
  "/accessibility": "main",
  "/biography": "other",
  "/books": "other",
  "/read": "other",
  "/anns-art": "art",
  "/delivery": "art",
};

export const LEGAL_PATHS = ["/privacy", "/terms", "/accessibility"];

export const OTHER_HOME_PATH = "/other-home";

// The gallery is the art site's home page: "/" there is rewritten to this
// route, and the bare path returns 301 to "/". Paintings are /anns-art/<id>.
export const ART_HOME_PATH = "/anns-art";

// Sites whose "/" is a rewrite, because the (main) group owns the "/" route.
const HOME_PATHS = { other: OTHER_HOME_PATH, art: ART_HOME_PATH };

// A path no route matches, so app/global-not-found.jsx (which reads the Host)
// renders the 404. Used for the unpublished legal pages on other and art: they live in
// the (main) group, whose own not-found would show the main site's chrome.
export const MISSING_PATH = "/__missing-page";

// Where the old /plays page lives now.
export const PLAYS_DESTINATION = "https://kidsbooks4u.com/books#school-plays";

export const DEFAULT_DEV_PORT = 3001;

export const FAVICON_PATH = "/favicon.ico";

/** The host's own favicon (public/icons/<site>/favicon.ico). */
export function faviconPath(site) {
  return `/icons/${siteKey(site)}/favicon.ico`;
}

function stripPort(host) {
  const value = String(host || "").trim().toLowerCase();
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end === -1 ? value : value.slice(1, end);
  }
  // A bare IPv6 address has more than one colon and no port to strip.
  if ((value.match(/:/g) || []).length > 1) return value;
  return value.split(":")[0];
}

function portOf(host) {
  const value = String(host || "").trim();
  const match = value.match(/:(\d+)$/);
  if (!match) return null;
  if (!value.startsWith("[") && (value.match(/:/g) || []).length > 1) return null;
  return match[1];
}

/** Loopback, *.localhost and *.test hosts. These never redirect. */
export function isLocalHost(host) {
  const name = stripPort(host);
  if (!name) return true;
  return (
    name === "localhost" ||
    name.endsWith(".localhost") ||
    name === "127.0.0.1" ||
    name.startsWith("127.") ||
    name === "::1" ||
    name === "0.0.0.0" ||
    name.endsWith(".test")
  );
}

/** Which site a host belongs to. Unknown hosts are main unless they start with other. or art. */
export function siteForHost(host) {
  const name = stripPort(host).replace(/^www\./, "");
  if (name === SITES.other.host || name.startsWith("other.")) return "other";
  if (name === SITES.art.host || name.startsWith("art.")) return "art";
  return "main";
}

const isAliasHost = (name) => Object.hasOwn(HOST_ALIASES, name);

function isKnownHost(name) {
  return isAliasHost(name) || Object.values(SITES).some((site) => site.host === name);
}

/** The site that owns a pathname, or null when every site serves it. */
export function ownerForPath(pathname, { legalPublished = false } = {}) {
  for (const [prefix, owner] of Object.entries(ROUTE_OWNER)) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      if (!legalPublished && LEGAL_PATHS.includes(prefix)) return null;
      return owner;
    }
  }
  return null;
}

function devPort(env = {}) {
  const port = Number(env.SITE_DEV_PORT);
  return Number.isInteger(port) && port > 0 ? port : DEFAULT_DEV_PORT;
}

function isTruthy(value) {
  return value === true || value === "1" || value === "true" || value === "yes";
}

/**
 * The routing variables from the runtime environment. Each is read as a
 * literal `process.env.NAME` so Vite can replace it (NODE_ENV always,
 * SITE_DEV_PORT in `vinext dev`), and guarded so the browser bundle, which has
 * no `process`, gets an empty value instead of a ReferenceError. In the
 * Worker, wrangler vars reach process.env through nodejs_compat.
 */
export function runtimeEnv() {
  const read = (fn) => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };
  return {
    NODE_ENV: read(() => process.env.NODE_ENV),
    SITE_PREVIEW: read(() => process.env.SITE_PREVIEW),
    SITE_DEV_PORT: read(() => process.env.SITE_DEV_PORT),
    VERCEL: read(() => process.env.VERCEL),
  };
}

/**
 * True when unknown hosts must not be sent to production: any non-production
 * build, SITE_PREVIEW set (start:vinext sets it for the local Worker), or a
 * Vercel deployment (VERCEL=1 is set on every Vercel build and function).
 */
export function isPreviewEnv(env = {}) {
  return env.NODE_ENV !== "production" || isTruthy(env.SITE_PREVIEW) || isTruthy(env.VERCEL);
}

/**
 * True when cross-site links should point at localhost / other.localhost / art.localhost:
 * `vinext dev`, or the local Worker preview (start:vinext sets SITE_PREVIEW).
 * Vercel previews keep production cross-site links.
 */
export function usesLocalLinks(env = {}) {
  return env.NODE_ENV !== "production" || isTruthy(env.SITE_PREVIEW);
}

/**
 * Absolute URL for a path on a site.
 *
 * With `host` set to a local host (localhost, other.localhost, art.localhost, 127.0.0.1),
 * the URL points at the local counterpart on the same port, so cross-site
 * links keep working in `vinext dev` and `wrangler dev`. With `dev: true`
 * and no host, the port comes from SITE_DEV_PORT (default 3001).
 * Otherwise it is the production URL.
 */
export function crossSiteUrl(site, path = "/", { host, env, dev = false } = {}) {
  const target = SITES[site] || SITES.main;
  const suffix = path.startsWith("/") || path.startsWith("#") || path.startsWith("?") ? path : `/${path}`;
  if (host && isLocalHost(host)) {
    const port = portOf(host);
    return `http://${target.devHost}${port ? `:${port}` : ""}${suffix}`;
  }
  if (dev) return `http://${target.devHost}:${devPort(env)}${suffix}`;
  return `${target.origin}${suffix}`;
}


function hasFileExtension(pathname) {
  const last = pathname.split("/").pop() || "";
  return /\.[a-z0-9]+$/i.test(last);
}

/**
 * Decide what to do with a request.
 *
 * @param {string} host  the Host header (port allowed)
 * @param {string} path  pathname, optionally with ?search
 * @param {{env?: object, legalPublished?: boolean, protocol?: string}} options
 *   The HTTP method does not matter: /api/* is never redirected, whatever the method.
 *   protocol is the scheme the visitor used ("http" or "https"); plain http
 *   on a production host is sent to https, so search engines see one URL.
 * @returns {{site: 'main'|'other'|'art', action: 'next'} |
 *           {site: 'main'|'other'|'art', action: 'rewrite', pathname: string} |
 *           {site: 'main'|'other'|'art', action: 'redirect', status: 301, location: string}}
 */
export function resolveRequest(host, path, { env = {}, legalPublished = false, protocol = "https" } = {}) {
  const raw = String(path || "/");
  const queryAt = raw.indexOf("?");
  const pathname = (queryAt === -1 ? raw : raw.slice(0, queryAt)) || "/";
  const search = queryAt === -1 ? "" : raw.slice(queryAt);
  const name = stripPort(host);
  const site = siteForHost(host);
  const next = { site, action: "next" };
  const redirect = (location) => ({ site, action: "redirect", status: 301, location });
  const alias = isAliasHost(name);
  const homeRewrite = HOME_PATHS[site] && pathname === "/"
    ? { site, action: "rewrite", pathname: HOME_PATHS[site] }
    : null;

  // 5. The API is never redirected on any host, so POST /api/reviews works on all of them.
  if (pathname === "/api" || pathname.startsWith("/api/")) return next;

  // Unpublished legal pages 404 on every host. On other and art the 404 comes
  // from global-not-found (that site's chrome), not the (main) group's not-found.
  if (site !== "main" && !alias && !legalPublished && LEGAL_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return { site, action: "rewrite", pathname: MISSING_PATH };
  }

  // The root favicon is per host (W6). proxy.ts matches /favicon.ico explicitly,
  // because its matcher otherwise skips paths with a file extension.
  // On an alias (www) it falls through to the redirect below, like every other path.
  if (pathname === FAVICON_PATH && !alias) {
    return { site, action: "rewrite", pathname: faviconPath(site) };
  }

  // 6. Local and preview hosts: never redirect. Only the home rewrites apply.
  // Known production host names still route with the preview flag set, so
  // curl Host-header checks against the local Worker behave like production.
  if (isLocalHost(host) || (!isKnownHost(name) && isPreviewEnv(env))) {
    return homeRewrite || next;
  }

  // Every rule below only works out the final URL, and a request that needs
  // any change gets one 301 straight to it. Search engines report each extra
  // hop as another "Page with redirect", so http + www + trailing slash +
  // wrong host is still a single redirect.

  // 7. A trailing slash is dropped (the framework's own 308 would add a hop).
  const finalPath = pathname.length > 1 ? pathname.replace(/\/+$/, "") || "/" : pathname;
  const isHttp = String(protocol).replace(/:$/, "").toLowerCase() === "http";
  const changed = isHttp || alias || !isKnownHost(name) || finalPath !== pathname;

  // 4. The old plays page.
  if (finalPath === "/plays") return redirect(PLAYS_DESTINATION);

  // 3. /other-home is only reachable through the rewrite of "/" on other.
  if (finalPath === OTHER_HOME_PATH || finalPath.startsWith(`${OTHER_HOME_PATH}/`)) {
    return redirect(`${SITES.other.origin}/${search}`);
  }

  // The gallery's address is the art site's home page.
  if (finalPath === ART_HOME_PATH) return redirect(`${SITES.art.origin}/${search}`);

  // 6. Unknown hosts in production go to main and 1. aliases (www, the old
  // other.allengillon.com) to their site; 0. plain http goes to https.
  let origin = SITES[isKnownHost(name) ? site : "main"].origin;

  // 2. Owned paths move to their own host. Static files are served on all.
  if (!hasFileExtension(finalPath)) {
    const owner = ownerForPath(finalPath, { legalPublished });
    if (owner) origin = SITES[owner].origin;
  }

  if (changed || origin !== `https://${name}`) return redirect(`${origin}${finalPath}${search}`);

  // 3. The other-site and art-site homes.
  return homeRewrite || next;
}

/** Nav links per site. Cross-site entries carry `site` and render as absolute <a>. */
export const NAV = {
  main: [
    { href: "/", label: "Home" },
    { href: "/hire", label: "Bookings" },
    { href: "/music", label: "Albums" },
  ],
  other: [
    { href: "/", label: "Home", aliases: [OTHER_HOME_PATH] },
    { href: "/books", label: "Stories" },
    { href: "/biography", label: "Timeless Duo" },
  ],
  art: [
    { href: "/", label: "Paintings", aliases: [ART_HOME_PATH] },
    { href: "/delivery", label: "Delivery" },
  ],
};

export const CROSS_LINK = {
  main: { site: "other", path: "/", label: "But wait, there's more" },
  other: { site: "main", path: "/", label: "Allen Gillon: bookings and albums (Allen's music site)" },
  art: { site: "main", path: "/", label: "Allen Gillon: bookings and albums (Allen's music site)" },
};

/** True when a nav link should carry aria-current="page". */
export function isCurrentNav(link, pathname) {
  if (!pathname) return false;
  if (link.href === "/") return pathname === "/" || (link.aliases || []).includes(pathname);
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}

// /comments "Back to" targets, per host. Each site only returns to its own pages.
const RETURN_PATTERNS = {
  main: /^\/(?:music(?:#[a-z0-9-]+)?|hire(?:#[a-z0-9-]+)?|shows|reviews)$/,
  other: /^\/(?:books(?:#[a-z0-9-]+)?|biography(?:#[a-z0-9-]+)?|read\/[a-z0-9-]+)$/,
  art: /^\/(?:delivery|anns-art\/[a-z0-9-]+)?$/,
};
const RETURN_DEFAULT = { main: "/shows", other: "/books", art: "/" };

export function safeReturnTo(site, requested) {
  const key = siteKey(site);
  return typeof requested === "string" && RETURN_PATTERNS[key].test(requested)
    ? requested
    : RETURN_DEFAULT[key];
}

export function defaultReturnTo(site) {
  return RETURN_DEFAULT[siteKey(site)];
}

/**
 * Inline script for app/layout.jsx: sets <html data-site="main|other|art">
 * before first paint, using the same rule as siteForHost(). The root layout
 * stays static because it never reads the request; body-level CSS, NowBar and
 * PageReader can read document.documentElement.dataset.site.
 */
export const SITE_MARKER_SCRIPT =
  `(function(h){document.documentElement.setAttribute("data-site",h==="${SITES.other.host}"||h.indexOf("other.")===0?"other":h==="${SITES.art.host}"||h.indexOf("art.")===0?"art":"main")})(location.hostname.toLowerCase().replace(/^www\\./,""))`;
