import { fileURLToPath } from "node:url";
import { defineConfig, passthroughImageService, sharpImageService } from "astro/config";
import node from "@astrojs/node";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import browserslist from "browserslist";
import { RUNTIME_EXTERNALS } from "./runtime-externals.ts";
import { BODY_LIMIT_BYTES } from "./src/lib/forms/limits.ts";
import { SITE } from "./src/lib/site.ts";

// Hybrid, not static and not server. `output: "static"` with an adapter
// present means every page prerenders to HTML at build time unless it
// opts out with `export const prerender = false`. Six routes opt out: the
// four under src/pages/api/ and the two pages that take input, /contact
// and /pots-migration. So the marketing surface is files on disk, and
// the Node process exists to take submissions, render those two pages
// and answer the health check.
//
// That split is the whole point of the shape — but it is a property of
// how the site is SERVED, not of this file. It only holds if the web
// server serves dist/client from disk and proxies just the dynamic
// routes. Point a proxy at Node for everything and you get the old
// shape back with extra steps: Node serving static bytes it has no
// reason to touch, and one crashed process taking every static page
// down with it. See "Serving contract" in CLAUDE.md.

// The browsers the site is built for are named once, as package.json's
// browserslist: Baseline 2022. That is the oldest Baseline year in which
// every browser has cascade layers. Tailwind puts every style in a layer,
// and a browser without layers applies none of them.
//
// Vite cannot read a browserslist (vitejs/vite#11489), so this names the
// same browsers its way: the oldest version of each engine it knows.
// Chrome's oldest covers the browsers built on Chromium (Samsung
// Internet, Opera Mobile and the rest), because a Baseline query picks
// their versions by engine, so none runs an older one. When Vite reads
// the browserslist itself, this goes.
//
// So browserslist is a dependency, like everything else the artifact is
// built from: a bump to it can change the CSS. caniuse-lite is not. The
// oldest versions, the ones that set the target, come from the Baseline
// mapping; caniuse-lite supplies the newest, and is declared only so it
// is kept current and browserslist does not warn that its data is old.
const VITE_BROWSERS: Record<string, string> = {
  chrome: "chrome",
  and_chr: "chrome",
  android: "chrome",
  edge: "edge",
  opera: "opera",
  firefox: "firefox",
  and_ff: "firefox",
  safari: "safari",
  ios_saf: "ios",
};

function cssTarget(): string[] {
  // With no config found, browserslist uses its own defaults, which would
  // build for browsers nobody chose.
  const queries = browserslist.loadConfig({ path: fileURLToPath(new URL(".", import.meta.url)) });
  if (!queries) throw new Error("astro.config.ts: package.json names no browserslist");
  const oldest = new Map<string, number>();
  for (const entry of browserslist(queries)) {
    const [name = "", version = ""] = entry.split(" ");
    const browser = VITE_BROWSERS[name];
    // parseFloat reads a range such as "15.2-15.3" as its first version.
    const v = Number.parseFloat(version);
    if (browser !== undefined && v < (oldest.get(browser) ?? Infinity)) oldest.set(browser, v);
  }
  return [...oldest].map(([browser, v]) => `${browser}${v}`);
}

export default defineConfig({
  site: SITE,
  // Trust the proxy's X-Forwarded-Proto and X-Forwarded-Host, but only for
  // this site's own https origin. Without this Astro never trusts them, so
  // behind a proxy that terminates TLS the request URL Node sees is
  // http://…, while a browser posting a form sends Origin: https://…, and
  // the origin check refuses every no-JavaScript submission with 403.
  // Measured: a form POST forwarded that way was refused before this was
  // set and accepted after. The only way round it without this is for the
  // proxy to rewrite Origin, which every host would have to know to do.
  //
  // Safe because the pattern is narrow: a forwarded host is used only if
  // it is this site's hostname, and anything else (a spoofed
  // X-Forwarded-Host) is ignored in favour of the real Host. A cross-site
  // POST is still refused. The serving contract in CLAUDE.md states what
  // the proxy must forward.
  security: {
    allowedDomains: [{ protocol: "https", hostname: new URL(SITE).hostname }],
  },
  output: "static",
  // bodySizeLimit: 256 KB rather than the adapter's default of 1 GiB,
  // which let one request store tens of megabytes. The longest valid
  // submission is 20,000 characters of details (src/lib/forms/limits.ts);
  // at worst three UTF-8 bytes a character, each percent-encoded, that is
  // about 180 KB, so no real submission comes near the cap. A body over it
  // cannot be read, and is answered 413 rather than as a validation failure.
  adapter: node({ mode: "standalone", bodySizeLimit: BODY_LIMIT_BYTES }),
  // No sessions. Left unset, the Node adapter turns on a store on the
  // filesystem, and the server bundle carried its driver and a path to it
  // under the build machine's node_modules, for a site that keeps nothing
  // between requests. false lets the build leave the session runtime out.
  session: false,
  trailingSlash: "never",
  // Sharp makes every image variant at build time, for the prerendered
  // pages, and nothing at runtime. The two pages rendered per request use
  // no image the build did not make, so the running server has none to
  // process. Passthrough as the runtime service leaves sharp out of the
  // server bundle; with sharp there, the release shipped sharp's
  // JavaScript and none of its native binary. And /_image, the endpoint
  // Astro injects into any server output to make images on request,
  // answers 404 (src/lib/api/image-endpoint.ts), since no page uses it.
  image: {
    service: { build: sharpImageService(), runtime: passthroughImageService() },
    endpoint: { route: "/_image", entrypoint: "./src/lib/api/image-endpoint.ts" },
  },
  // No UI framework integration, deliberately, and no carousel library
  // either. Nothing on this site needs one: the animations are
  // IntersectionObserver, the menu is <details>, the lightbox is
  // <dialog> plus CSS scroll-snap, and the forms post HTML. Adding a
  // framework here would put a runtime in the browser that no page has
  // a use for — and check:bundles budgets every prerendered page's
  // JavaScript, the homepage at 1 KB, so doing it would fail the build
  // rather than quietly regress. If something ever genuinely needs one,
  // that is the moment to argue for it — not before.
  // The sitemap lists pages only, so it does not declare the news, image,
  // video and hreflang vocabularies it never uses.
  integrations: [
    sitemap({ namespaces: { news: false, image: false, video: false, xhtml: false } }),
    // The 404 at /_image above is for the built server. `astro dev` makes
    // every image on request through that same endpoint, so with it set
    // for every command, from v1.22.0, no picture loaded in dev: all 385
    // /_image requests the pages make answered 404. Dev gets back the
    // endpoint Astro uses there by default, which reads a local image
    // only where Vite's fs.allow and fs.deny permit.
    {
      name: "vigario:image-endpoint-in-dev",
      hooks: {
        "astro:config:setup": ({ command, updateConfig }) => {
          if (command !== "dev") return;
          updateConfig({ image: { endpoint: { entrypoint: "astro/assets/endpoint/dev" } } });
        },
      },
    },
  ],
  vite: {
    plugins: [
      tailwindcss(),
      // noExternal bundles every dependency into the server output, so
      // the deployed artifact needs no node_modules beyond the native
      // addon that cannot be bundled. See runtime-externals.ts — that
      // list is shared with the release script so the two cannot drift.
      //
      // IT MUST NOT APPLY IN DEV. Set unconditionally it also routes
      // every dependency through Vite's SSR module runner, which
      // executes modules as ESM — and picomatch, reached via
      // @astrojs/node, is CommonJS. `astro dev` died on `require is not
      // defined` from the moment this was introduced, while `astro
      // build` stayed green because rolldown does the CJS interop the
      // dev runner does not. The gate never ran `astro dev`, so nothing
      // caught it.
      //
      // A plugin `config` hook is how Vite exposes the command, which
      // Astro's plain `vite` object cannot express.
      {
        name: "vigario:bundle-ssr-deps-on-build",
        config(_config, { command }) {
          if (command !== "build") return;
          return { ssr: { noExternal: true } };
        },
      },
      // Bundling copies every dependency's code into dist/server, and the
      // release tarball is a public download of it. MIT and ISC, most of
      // what is bundled, have every copy carry the copyright and
      // permission notice, which the bundle mostly drops. Vite's
      // build.license writes each bundled package's name, version,
      // licence and licence text to one file; check:release reads it.
      //
      // For the server only. The browser scripts bundle nothing of
      // anyone else's, so the client's file would say exactly that, from
      // a site that serves the Geist font files to every visitor.
      //
      // Not the default name, .vite/license.md: a notice owed to whoever
      // receives the code goes where they will see it, beside entry.mjs,
      // rather than in a hidden folder. (Until 7.4.11 Astro also deleted
      // that folder once it had read its manifest, file and all.)
      {
        name: "vigario:third-party-licences",
        configEnvironment(name) {
          if (name !== "ssr") return;
          return { build: { license: { fileName: "THIRD-PARTY-LICENSES.md" } } };
        },
      },
    ],
    // Emit scripts as files rather than inlining them. Inline script is
    // the one thing that forces a CSP to carry hashes — a per-page policy
    // regenerated whenever a script changes, which silently becomes a
    // broken page when it is not. External, the whole rule is
    // `script-src 'self'`.
    //
    // It costs nothing. The bytes are identical and the HTML is smaller;
    // and since HTML is no-cache while /_astro is immutable, inline
    // script was re-sent on every navigation where a file is fetched once.
    //
    // cssTarget: the browsers above. Astro builds with `target: "esnext"`,
    // which names no browser; Vite hands that to Lightning CSS to minify
    // the CSS, and with no browser to serve it dropped prefixes Tailwind
    // had added. The nav's blur lost -webkit-backdrop-filter, which Safari
    // before 18 needs to render it. Tailwind compiles for newer browsers
    // than these (Chrome 111, Firefox 128, Safari 16.4, hard-coded in
    // @tailwindcss/node), so the minifier also writes what the older ones
    // need: a hex fallback for each lab(), oklab() and oklch() colour,
    // which Chrome before 111 and Firefox before 113 ignore, and min-width
    // breakpoints, because Safari before 16.4 ignores `width >=`. The
    // JavaScript target stays esnext.
    build: {
      assetsInlineLimit: 0,
      cssTarget: cssTarget(),
    },
    ssr: { external: RUNTIME_EXTERNALS },
    // The dev server refuses files outside the project, and the secrets
    // inside it (.env*, *.pem, .git), but by default only where Vite reads
    // the file itself. A file a plugin's own `load` hook reads was served
    // unchecked: on vite 8.4.1 and astro 7.4.13, `astro dev` answered
    // /@fs/<any path>.md with the file's contents, because Astro's
    // Markdown plugin reads it, so every Markdown file this account can
    // read was one request away. "extended" applies the same check to
    // those, and the request is a 403. Most of Vite's published dev-server
    // advisories were bypasses of exactly this check, so it is worth
    // having in more places. Listening on localhost does not keep a dev
    // server private: every account on the machine can reach it.
    //
    // Dev only: the build reads no `server` option.
    server: { fs: { strict: "extended" } },
  },
});
