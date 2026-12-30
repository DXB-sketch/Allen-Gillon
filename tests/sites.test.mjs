import test from "node:test";
import assert from "node:assert/strict";
import {
  ROUTE_OWNER,
  crossSiteUrl,
  isCurrentNav,
  isPreviewEnv,
  NAV,
  resolveRequest,
  runtimeEnv,
  safeReturnTo,
  siteForHost,
  SITE_MARKER_SCRIPT,
  usesLocalLinks,
} from "../lib/sites.mjs";

const PROD = { NODE_ENV: "production" };
const DEV = { NODE_ENV: "development" };
const MAIN = "allengillon.com";
const OTHER = "kidsbooks4u.com";
const ART = "annsartroom.com";
const OLD = "other.allengillon.com"; // the old address of kidsbooks4u.com

const is3xx = (result) => result.action === "redirect" && result.status >= 300 && result.status < 400;

// [description, host, path, options, expected]
const table = [
  // www to apex
  ["www root goes to apex", "www.allengillon.com", "/", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/" }],
  ["http main goes to https", "allengillon.com", "/music?x=1", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://allengillon.com/music?x=1" }],
  ["http other goes to https", "kidsbooks4u.com", "/", { env: PROD, protocol: "http:" }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],
  ["http www goes straight to https apex", "www.allengillon.com", "/hire", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["http localhost is left alone", "localhost:3001", "/", { env: PROD, protocol: "http" }, { action: "next" }],
  ["www robots.txt goes to apex", "www.allengillon.com", "/robots.txt", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/robots.txt" }],
  ["www sitemap.xml goes to apex", "www.allengillon.com", "/sitemap.xml", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/sitemap.xml" }],
  ["www favicon goes to apex", "www.allengillon.com", "/favicon.ico", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/favicon.ico" }],
  ["www keeps path and query", "www.allengillon.com", "/music?x=1", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/music?x=1" }],

  // one redirect straight to the final URL, never a chain
  ["http main /books goes straight to https other", MAIN, "/books", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books" }],
  ["http www /books goes straight to https other", "www.allengillon.com", "/books?x=1", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books?x=1" }],
  ["www /read/slug goes straight to other", "www.allengillon.com", "/read/little-ray", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/read/little-ray" }],
  ["main trailing slash is dropped", MAIN, "/hire/", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["main /books/ goes straight to other without the slash", MAIN, "/books/?a=b", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books?a=b" }],
  ["http www /hire/ is one redirect", "www.allengillon.com", "/hire/", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["other /other-home/ goes to other /", OTHER, "/other-home/", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],
  ["main /plays/ goes to school plays", MAIN, "/plays/", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books#school-plays" }],
  ["http main /plays goes to school plays", MAIN, "/plays", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books#school-plays" }],
  ["other /anns-art/ goes to the art home", OTHER, "/anns-art/", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/" }],
  ["main / is left alone", MAIN, "/", { env: PROD }, { action: "next" }],

  // owned paths across hosts
  ["main /books goes to other", MAIN, "/books", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books" }],
  ["main /read/slug goes to other", MAIN, "/read/little-ray", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/read/little-ray" }],
  ["other /hire goes to main", OTHER, "/hire", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["other /music keeps query", OTHER, "/music?a=b", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/music?a=b" }],

  // owned paths stay on their own host
  ["main /hire renders", MAIN, "/hire", { env: PROD }, { action: "next" }],
  ["main / renders", MAIN, "/", { env: PROD }, { action: "next" }],
  ["other /books renders", OTHER, "/books", { env: PROD }, { action: "next" }],

  // the art site: "/" is the gallery, paintings and delivery are its own pages
  ["art / rewrites to the gallery", ART, "/", { env: PROD }, { action: "rewrite", pathname: "/anns-art" }],
  ["art /anns-art returns 301 to /", ART, "/anns-art", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/" }],
  ["art painting renders", ART, "/anns-art/ann-1", { env: PROD }, { action: "next" }],
  ["art /delivery renders", ART, "/delivery", { env: PROD }, { action: "next" }],
  ["art /comments renders", ART, "/comments", { env: PROD }, { action: "next" }],
  ["main /anns-art goes to the art home", MAIN, "/anns-art", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/" }],
  ["other painting goes to art", OTHER, "/anns-art/ann-1", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/anns-art/ann-1" }],
  ["art /books goes to other", ART, "/books", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books" }],
  ["art /hire goes to main", ART, "/hire", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["art /privacy while unpublished 404s", ART, "/privacy", { env: PROD }, { action: "rewrite", pathname: "/__missing-page" }],
  ["www art goes to apex", "www.annsartroom.com", "/delivery?x=1", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/delivery?x=1" }],
  ["www art / goes to apex", "www.annsartroom.com", "/", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://annsartroom.com/" }],
  ["www kids / goes to apex", "www.kidsbooks4u.com", "/", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],
  ["www kids favicon goes to apex", "www.kidsbooks4u.com", "/favicon.ico", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/favicon.ico" }],
  ["art.localhost / rewrites to the gallery", "art.localhost:3001", "/", { env: PROD }, { action: "rewrite", pathname: "/anns-art" }],
  ["art.localhost /anns-art never redirects", "art.localhost:3001", "/anns-art", { env: PROD }, { action: "next" }],

  // the old other.allengillon.com: one 301 straight to the page's new address
  ["old host / goes to other", OLD, "/", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],
  ["old host /read/slug goes to other", OLD, "/read/little-ray", { env: PROD, protocol: "http" }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/read/little-ray" }],
  ["old host /anns-art goes to the art home", OLD, "/anns-art", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/" }],
  ["old host painting goes to art", OLD, "/anns-art/ann-1", { env: PROD }, { action: "redirect", status: 301, location: "https://annsartroom.com/anns-art/ann-1" }],
  ["old host /hire goes to main", OLD, "/hire", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/hire" }],
  ["old host /privacy is one redirect", OLD, "/privacy", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/privacy" }],
  ["old host /api/reviews is not redirected", OLD, "/api/reviews", { env: PROD }, { action: "next" }],

  // shared paths
  ["main /comments renders", MAIN, "/comments?subject=x", { env: PROD }, { action: "next" }],
  ["other /comments renders", OTHER, "/comments", { env: PROD }, { action: "next" }],
  ["static file on other host is not redirected", OTHER, "/images/albums/misty.webp", { env: PROD }, { action: "next" }],
  ["book asset on main host is not redirected", MAIN, "/books/little-ray/p001.webp", { env: PROD }, { action: "next" }],

  // other-site home
  ["other / rewrites to /other-home", OTHER, "/", { env: PROD }, { action: "rewrite", pathname: "/other-home" }],
  ["other /other-home returns 301 to /", OTHER, "/other-home", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],
  ["main /other-home returns 301 to other /", MAIN, "/other-home", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/" }],

  // plays
  ["main /plays goes to school plays", MAIN, "/plays", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books#school-plays" }],
  ["other /plays goes to school plays", OTHER, "/plays", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books#school-plays" }],

  // api is never redirected (resolveRequest ignores the method; e2e/sites.spec.mjs sends real POSTs)
  ["main /api/reviews", MAIN, "/api/reviews", { env: PROD }, { action: "next" }],
  ["other /api/reviews", OTHER, "/api/reviews", { env: PROD }, { action: "next" }],
  ["www /api/reviews", "www.allengillon.com", "/api/reviews", { env: PROD }, { action: "next" }],
  ["unknown host /api/reviews", "allen-gillon.example.workers.dev", "/api/reviews", { env: PROD }, { action: "next" }],

  // legal pages: main only once published, 404 on both while unpublished
  ["other /privacy while unpublished 404s through global-not-found", OTHER, "/privacy", { env: PROD }, { action: "rewrite", pathname: "/__missing-page" }],
  ["other /privacy once published goes to main", OTHER, "/privacy", { env: PROD, legalPublished: true }, { action: "redirect", status: 301, location: "https://allengillon.com/privacy" }],
  ["main /terms once published renders", MAIN, "/terms", { env: PROD, legalPublished: true }, { action: "next" }],

  // unknown hosts
  ["unknown host in production goes to main", "allen-gillon.example.workers.dev", "/music", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/music" }],
  ["unknown host in development never redirects", "preview.example.com", "/books", { env: DEV }, { action: "next" }],
  ["unknown host with preview flag never redirects", "preview.example.com", "/books", { env: { NODE_ENV: "production", SITE_PREVIEW: "1" } }, { action: "next" }],
  ["LAN IP with preview flag (start:vinext) never redirects", "192.168.1.5:8787", "/books", { env: { NODE_ENV: "production", SITE_PREVIEW: "1" } }, { action: "next" }],
  ["LAN IP in production goes to main", "192.168.1.5:8787", "/music", { env: PROD }, { action: "redirect", status: 301, location: "https://allengillon.com/music" }],
  ["LAN IP in production goes straight to the owning host", "192.168.1.5:8787", "/books", { env: PROD }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books" }],
  ["Vercel deployment never redirects", "allen-gillon.vercel.app", "/music", { env: { NODE_ENV: "production", VERCEL: "1" } }, { action: "next" }],
  ["known host still routes with preview flag", MAIN, "/books", { env: { NODE_ENV: "production", SITE_PREVIEW: "1" } }, { action: "redirect", status: 301, location: "https://kidsbooks4u.com/books" }],
  ["unknown other.* host in development rewrites home", "other.preview.example.com", "/", { env: DEV }, { action: "rewrite", pathname: "/other-home" }],

  // loopback and *.localhost never redirect, even in production
  ["localhost /books", "localhost:3001", "/books", { env: PROD }, { action: "next" }],
  ["127.0.0.1 /books", "127.0.0.1:8787", "/books", { env: PROD }, { action: "next" }],
  ["[::1] /books", "[::1]:8787", "/books", { env: PROD }, { action: "next" }],
  ["localhost /plays", "localhost", "/plays", { env: PROD }, { action: "next" }],
  ["localhost /other-home", "localhost:8787", "/other-home", { env: PROD }, { action: "next" }],
  ["other.localhost /hire", "other.localhost:3001", "/hire", { env: PROD }, { action: "next" }],
  ["other.localhost / rewrites to /other-home", "other.localhost:3001", "/", { env: PROD }, { action: "rewrite", pathname: "/other-home" }],
  ["other.localhost /other-home", "other.localhost:3001", "/other-home", { env: PROD }, { action: "next" }],
  ["site.test /hire", "allen.test", "/hire", { env: PROD }, { action: "next" }],
  ["empty host", "", "/books", { env: PROD }, { action: "next" }],
];

for (const [description, host, path, options, expected] of table) {
  test(`resolveRequest: ${description}`, () => {
    const result = resolveRequest(host, path, options);
    for (const [key, value] of Object.entries(expected)) {
      assert.equal(result[key], value, `${key} for ${host}${path}`);
    }
    if (expected.action !== "redirect") assert.equal(is3xx(result), false);
  });
}

test("every owned path returns 301 across hosts in production", () => {
  const hosts = { main: MAIN, other: OTHER, art: ART };
  for (const [prefix, owner] of Object.entries(ROUTE_OWNER)) {
    for (const path of [prefix, `${prefix}/child`]) {
      const home = path === "/anns-art"; // the art site's own "/"
      for (const [site, host] of Object.entries(hosts)) {
        const result = resolveRequest(host, path, { env: PROD, legalPublished: true });
        if (site === owner && !home) {
          assert.notEqual(result.action, "redirect", `${path} on its own host`);
          continue;
        }
        assert.equal(result.action, "redirect", `${host}${path}`);
        assert.equal(result.status, 301);
        assert.equal(result.location, `https://${hosts[owner]}${home ? "/" : path}`);
      }
    }
  }
});

test("loopback and *.localhost hosts never redirect for any path", () => {
  const hosts = ["localhost", "localhost:3001", "localhost:8787", "127.0.0.1", "127.0.0.1:8787", "::1", "[::1]:3001", "other.localhost", "other.localhost:3101", "art.localhost", "anything.localhost"];
  const paths = ["/", "/other-home", "/plays", "/api/reviews", ...Object.keys(ROUTE_OWNER), "/read/little-ray", "/comments"];
  for (const env of [PROD, DEV, {}]) {
    for (const host of hosts) {
      for (const path of paths) {
        const result = resolveRequest(host, path, { env, legalPublished: true });
        assert.equal(is3xx(result), false, `${host}${path} redirected to ${result.location}`);
      }
    }
  }
});

test("/api/reviews is never 3xx on either host in any environment", () => {
  for (const host of [MAIN, OTHER, ART, OLD, "www.allengillon.com", "localhost:8787", "other.localhost:8787"]) {
    for (const env of [PROD, DEV]) {
      assert.equal(is3xx(resolveRequest(host, "/api/reviews", { env })), false, host);
    }
  }
});

test("siteForHost", () => {
  assert.equal(siteForHost(MAIN), "main");
  assert.equal(siteForHost("www.allengillon.com"), "main");
  assert.equal(siteForHost(OTHER), "other");
  assert.equal(siteForHost("www.kidsbooks4u.com"), "other");
  assert.equal(siteForHost(OLD), "other");
  assert.equal(siteForHost(ART), "art");
  assert.equal(siteForHost("www.annsartroom.com"), "art");
  assert.equal(siteForHost("art.localhost:3001"), "art");
  assert.equal(siteForHost("other.localhost:3001"), "other");
  assert.equal(siteForHost("localhost:3001"), "main");
  assert.equal(siteForHost("127.0.0.1"), "main");
});

test("crossSiteUrl uses production, local or SITE_DEV_PORT origins", () => {
  assert.equal(crossSiteUrl("other", "/books"), "https://kidsbooks4u.com/books");
  assert.equal(crossSiteUrl("art", "/"), "https://annsartroom.com/");
  assert.equal(crossSiteUrl("art", "/", { host: "localhost:8787" }), "http://art.localhost:8787/");
  assert.equal(crossSiteUrl("main", "/hire"), "https://allengillon.com/hire");
  assert.equal(crossSiteUrl("other", "/", { host: "localhost:8787" }), "http://other.localhost:8787/");
  assert.equal(crossSiteUrl("main", "/shows", { host: "other.localhost:3101" }), "http://localhost:3101/shows");
  assert.equal(crossSiteUrl("main", "/", { host: "allengillon.com" }), "https://allengillon.com/");
  assert.equal(crossSiteUrl("other", "/", { dev: true }), "http://other.localhost:3001/");
  assert.equal(crossSiteUrl("other", "/", { dev: true, env: { SITE_DEV_PORT: "8787" } }), "http://other.localhost:8787/");
});

test("preview and local-link flags", () => {
  assert.equal(isPreviewEnv(PROD), false);
  assert.equal(isPreviewEnv(DEV), true);
  assert.equal(isPreviewEnv({}), true);
  assert.equal(isPreviewEnv({ NODE_ENV: "production", SITE_PREVIEW: "1" }), true);
  assert.equal(isPreviewEnv({ NODE_ENV: "production", VERCEL: "1" }), true);
  // Local links in dev and in the local Worker preview, not on Vercel or in production.
  assert.equal(usesLocalLinks(PROD), false);
  assert.equal(usesLocalLinks(DEV), true);
  assert.equal(usesLocalLinks({ NODE_ENV: "production", SITE_PREVIEW: "1" }), true);
  assert.equal(usesLocalLinks({ NODE_ENV: "production", VERCEL: "1" }), false);
});

test("runtimeEnv reads the routing variables from process.env", () => {
  const saved = { SITE_PREVIEW: process.env.SITE_PREVIEW, VERCEL: process.env.VERCEL };
  process.env.SITE_PREVIEW = "1";
  delete process.env.VERCEL;
  try {
    const env = runtimeEnv();
    assert.equal(env.SITE_PREVIEW, "1");
    assert.equal(env.VERCEL, undefined);
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("the html data-site script uses the siteForHost rule", () => {
  for (const [hostname, site] of [["kidsbooks4u.com", "other"], ["www.kidsbooks4u.com", "other"], ["other.allengillon.com", "other"], ["annsartroom.com", "art"], ["art.localhost", "art"], ["art-lovers.example", "main"], ["other.localhost", "other"], ["allengillon.com", "main"], ["localhost", "main"]]) {
    const attrs = {};
    const document = { documentElement: { setAttribute: (name, value) => { attrs[name] = value; } } };
    new Function("document", "location", SITE_MARKER_SCRIPT)(document, { hostname });
    assert.equal(attrs["data-site"], site, hostname);
    assert.equal(siteForHost(hostname), site, hostname);
  }
});

test("other Home link is current on / and on /other-home", () => {
  const home = NAV.other[0];
  assert.equal(isCurrentNav(home, "/"), true);
  assert.equal(isCurrentNav(home, "/other-home"), true);
  assert.equal(isCurrentNav(home, "/books"), false);
  assert.equal(isCurrentNav(NAV.other[1], "/books"), true);
  assert.equal(isCurrentNav(NAV.main[0], "/other-home"), false);
});

test("comment returnTo is whitelisted per host", () => {
  assert.equal(safeReturnTo("art", "/anns-art/ann-1"), "/anns-art/ann-1");
  assert.equal(safeReturnTo("art", "/delivery"), "/delivery");
  assert.equal(safeReturnTo("art", "/books"), "/");
  assert.equal(safeReturnTo("other", "/anns-art"), "/books");
  assert.equal(safeReturnTo("main", "/music#originals"), "/music#originals");
  assert.equal(safeReturnTo("main", "/books#stories"), "/shows");
  assert.equal(safeReturnTo("other", "/books#stories"), "/books#stories");
  assert.equal(safeReturnTo("other", "/read/little-ray"), "/read/little-ray");
  assert.equal(safeReturnTo("other", "/music"), "/books");
  assert.equal(safeReturnTo("main", "/biography"), "/biography");
  assert.equal(safeReturnTo("other", "/biography"), "/books");
  assert.equal(safeReturnTo("other", "https://evil.example/"), "/books");
  assert.equal(safeReturnTo("main", "//evil.example"), "/shows");
});

