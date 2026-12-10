# CLAUDE.md

Context Claude Code needs at the start of every conversation to work
effectively on this codebase. Vocabulary + guardrails + canonical
paths. Everything else is discoverable via grep/glob — don't duplicate
here.

See `README.md` for the feature showcase and design rationale.

## What this is

Public marketing site for Vigario Technology Solutions (VTS), an
independent IT consultancy. It has two jobs: **brand presence** and
**lead generation**. The case studies and service pages do the first;
the forms do the second.

That ordering explains where the care goes. A form that loses what
someone typed is a lead thrown away, and nothing upstream recovers it —
which is why the never-erase invariant below is treated as a hard
property of the code rather than a nicety. `/pots-migration` is one
campaign landing page on that surface, not the reason the site exists.

Stack: Astro 7 hybrid, Tailwind v4, better-sqlite3, nodemailer with
plain-HTML templates in `src/emails/templates.ts`, zod for validation.
No auth, no API consumers other than the site's own forms.

**No UI framework, and that is load-bearing.** Nothing here needs one:
the menu is `<details>`, the reveal is one CSS rule armed by a 500-byte
script, the lightbox is `<dialog>` plus scroll-snap, page changes
cross-fade by one CSS at-rule (`@view-transition`), instant navigation is
a speculation-rules file the server points at, and the forms post HTML.
No page ships a framework: a plain page carries about 500 B (the scroll
reveal), a case study with screenshots about 5.2 KB, image viewer
included, and the two input pages about 5.9 KB, form script included.
`npm run check:bundles` budgets every prerendered page, following
imports, locally and in CI. If
something ever genuinely needs a framework, argue for it then — do not
reintroduce one to solve a problem the platform already solves.

License: **AGPL-3.0-or-later** for the software, with two categories
reserved and not granted — brand imagery in `src/assets/images/`, and
the written content (case studies, service descriptions, landing copy).
`LICENSE-NOTICE.md` draws that line path by path and is the file to
update if anything moves. Everything it does not name is granted, so new
code needs no entry there, and new copy that speaks for the business
gets one.

The boundary is load-bearing rather than decorative. The reservation
previously named `public/images/`, which the Astro rebuild emptied when
images moved to `src/assets/` for build-time processing — so it reserved
nothing while appearing to reserve everything. And the README described
the marketing copy as covered by AGPL and then asked readers not to take
it, which granted the thing it was asking people to leave alone. A
request is not a licence term.

## Deploy contract — the repo releases, the host installs

This repository builds, gates and **releases**. It does not install
anything anywhere, and it holds no tool that runs on a server.

`Release` (`workflow_dispatch`, from `main` only; a dry run, which writes
nothing, may run from a branch) computes the version
from the commits, runs the same gate every pull request runs (`ci.yml`,
called), then splits in two. `build` makes one self-contained tarball
and proves it runs (`check:release`: unpacked, checked against its
manifest, booted from its own `node_modules` and posted to by
`check:forms`). It runs the whole dependency tree, so it holds no secret
and no signing identity. `publish`, in the `release` environment, runs
nothing from `node_modules`: it checks the tarball is the one `build`
checked, attests it through Sigstore, writes the version and changelog
as a forge-signed commit on a branch of its own, `release/vX.Y.Z`, and
publishes at that commit: a draft release, the artifact and its
attestation bundle attached, then published, which is what creates the
tag. Only then is `main`
fast-forwarded to the release commit, so `main` never claims a version
before the release exists. Nothing is written until the artifact is
built, run and attested, and a failure up to publishing leaves `main` as
it was. Publishing is refused if `main` has moved since the branch was
cut, because a published tag `main` cannot fast-forward to could not be
repaired. That check runs a moment before the tag exists, so a merge in
those seconds still lands between them: merging waits while a release
runs. A failure after publishing leaves `main` one commit behind the
release; dispatching again with `auto` finishes it by moving `main`, and
a run asking for a bump level is refused until it has. It finishes only
the release's own commit, never whatever a tag names: the App's, signed
by GitHub, changing nothing but the version and the changelog, with a
published release. Only the App may create a `v` tag at all
(`.github/rulesets/version-tags.json`). The dispatch
takes a bump (`auto`, `patch`, `minor`, `major`), never a
version: a level is one step from the last release tag, so a version is
never skipped or reused, and one whose tag already exists is refused
before anything runs.

The artifact is `dist/` (with `dist/server/THIRD-PARTY-LICENSES.md`,
the licence of every third-party package in the tarball: what the server
bundles, written by Vite's `build.license`, then what `make-release.ts`
adds beside it, the packages in `node_modules/` and the SQLite compiled
into better-sqlite3's binary), `node_modules/` (better-sqlite3, for the native addon
that cannot be bundled, at the lockfile's version and checked against its
hash: its prebuilt linux-x64 binary and the code that loads it, with what
only compiling it needs removed, its C and C++ source and node-addon-api,
its one dependency), a generated
`package.json` naming better-sqlite3 and a `package-lock.json` holding the
entries copied from the repo's that `npm ci` installed from (node-addon-api's
among them: the lockfile records the install, before the compile-only
files were removed), `CHANGELOG.md`,
`LICENSE` and `LICENSE-NOTICE.md`, `RELEASE` (the version, the commit the
source came from, the platform and Node that built it, and whether the
tree held uncommitted changes, which a release refuses), and `MANIFEST.sha256` — a sha256 of every other file in the tree. It runs
on `node dist/server/entry.mjs` with `SQLITE_PATH` set, needs no
toolchain and no network, and is about 18 MB, most of it image variants.

**Installing it is the host's job, and the tools for that live on the
host.** Fetching, verifying and swapping a release are operations on a
machine, not on this codebase — and a verifier shipped from the
repository it verifies proves nothing about the artifact it checks. What
this repo owes an installer is the contract above plus the attestation,
and `MANIFEST.sha256` inside the tarball, which answers "is the installed
tree still what was built" at any time afterwards, as a whole-archive
checksum cannot. The release carries the attestation beside the tarball,
as `vigario-website-X.Y.Z.tar.gz.sigstore.json`: frozen with it, and
verifiable with no network through `--bundle`, where the copy GitHub
keeps can be deleted. Everything the attestation can vouch for is only
vouched for if the verifier asks.

Two checks, each answering its own question, with `gh` 2.102.0 or later.
The comment under each command is the line a pass ends with:

```bash
# Is this file what vX.Y.Z published? GitHub's own attestation, made
# when the immutable release was published.
gh release verify-asset vX.Y.Z vigario-website-X.Y.Z.tar.gz -R TylerVigario/website
# ✓ Verification succeeded! vigario-website-X.Y.Z.tar.gz is present in release vX.Y.Z

# Was it built by the release workflow, from main, on GitHub's machines?
# The build provenance, read from the bundle the release carries.
gh attestation verify vigario-website-X.Y.Z.tar.gz \
  --bundle vigario-website-X.Y.Z.tar.gz.sigstore.json \
  --repo TylerVigario/website \
  --signer-workflow TylerVigario/website/.github/workflows/release.yml \
  --source-ref refs/heads/main \
  --deny-self-hosted-runners \
  --format json --jq '.[].verificationResult.signature.certificate.buildSignerURI'
# https://github.com/TylerVigario/website/.github/workflows/release.yml@refs/heads/main
```

A pass is exit 0 and that line. Run from a script, `gh attestation
verify` prints nothing when it passes, so the `--jq` has it name the
signer, and a check reads for that line rather than for silence.

`--repo` alone accepts an attestation from any workflow in the
repository, built from any branch: on a scratch repository it passed one
made by another workflow, and one built on a side branch by the
workflow it was meant to pin. `--signer-workflow` narrows it to this
workflow, `--source-ref` to a run from `main`, and
`--deny-self-hosted-runners` to a GitHub-hosted machine, which is the
only kind this workflow uses. Before 2.102.0, `gh` matched
`--signer-workflow` against only the start of the signer's identity and
compared `--source-ref` without regard to case (GHSA-wjmr-j3rp-mh2g,
GHSA-4mq3-hpgx-9cx8): 2.101.0 passed a signer pinned to the start of a
branch name, a workflow named by the start of its file name, and the
branch in the wrong case, all of which 2.103.3 refuses.

With `--custom-trusted-root` (from `gh attestation trusted-root`), the
second check needs no network at all. A release from before the bundle
was attached carries none: without `--bundle`, the same command fetches
the attestation from GitHub's API instead.

The tarball is meant to be a function of its commit, so a rebuild can be
compared with the attested sha256 instead of trusting the attestation's
account of what was built. `make-release.ts` dates everything from the
commit (`SOURCE_DATE_EPOCH`), installs the runtime tree from the
lockfile with `npm ci`, so each package is checked against the hash the
lockfile records and a tarball the registry serves differently is
refused, fixes Astro's `key` and writes the archive itself, in Node
(`scripts/tar-gz.ts`, held by a test to the bytes GNU tar writes), so
the Node `.nvmrc` names is the whole toolchain. A rebuild needs
nodejs.org's build of that Node, Linux x64, and the runner's checkout
path (`/home/runner/work/website/website`), because Astro writes
absolute source paths into the server bundle. A distribution's build of
the same version may link the system's zlib, as Fedora's does, and
compress the archive differently; the release script warns when it runs
on one.

It needs the release's environment as well, because Astro writes part
of that into `dist/server/entry.mjs`. Its actions runtime, bundled
though the site has none, reads `import.meta.env?.PROD` and `?.DEV`.
Astro takes the `?.` for a read of the whole object, and writes into
each of those two modules every variable the build sees, from the
environment or a `.env*` file, whose name appears anywhere in the
module's source. v1.23.1 carries `CI` (`true`), `VERSION` (`1.23.1`) and
`_`, the npm the step's bash ran
(`/opt/hostedtoolcache/node/24.22.3/x64/bin/npm`). That reaches the
build because npm's script shell on the runner is dash, which passes `_`
on where bash would replace it. So a rebuild puts that Node at
setup-node's path, sets `CI` and `VERSION` as the release did, runs npm
from bash with `npm_config_script_shell=/usr/bin/dash`, and has no other
variable Astro would match: `PORT`, from `.env.example`, is one, whether
set in the environment or in `.env.local`. Measured on v1.23.1 (astro
7.4.13): a rebuild that way matches the attested sha256 byte for byte,
from a cold cache as from a warm one. With bash as the script shell and
no `CI` or `VERSION`, or with `PORT` set, `entry.mjs` differs, and
nothing else does but its line in `MANIFEST.sha256`. None of it is
secret, since the build job holds no secret. Astro has called the
matching a bug to fix, so an Astro update is the time to check what
`entry.mjs` carries.

**Astro's `key` is public, so nothing may rely on it.** Astro encrypts
the props of server islands with a key it bakes into
`dist/server/entry.mjs`, and reads `ASTRO_KEY` only at build: the running
server takes the key from its own bundle and has no way to be given a
private one. The release publishes that bundle, so the key in it is
public, whatever it is; v1.21.1's decodes and encrypts with Astro's own
functions. It used to be random per build "to keep it secret", which
kept nothing secret and was the last field that differed between
rebuilds. `make-release.ts` now sets it to 32 zero bytes, plainly not a
secret. The rule that follows: an island's props are readable and
forgeable by anyone, so the site has no server islands, and anything
that loads after its page goes through an endpoint that validates its
input, as the forms do.

**Settings are read when the server runs, never at build.** Vite
replaces `import.meta.env.X` in server code with X's value at build
(Astro's environment variables guide: "statically replaced at build
time"), and the release publishes that bundle. A secret read that way
ships in a public release, and any setting read that way makes the
tarball depend on the machine that built it. Measured: a variable set
only for the build and read as `import.meta.env.X` in a route came out
as its value in `dist/server`, while the same read through `process.env`
stayed a read. So every setting comes from `process.env`, and ESLint
refuses any `import.meta.env` read but Astro's own flags (`PROD`, `DEV`,
`MODE`, `SSR`, `BASE_URL`, `SITE`, `ASSETS_PREFIX`), which are the same
on every machine.

What is true about the app regardless of what ships it: `astro build`
emits `dist/client/` (the static tree, which a web server serves
directly) and `dist/server/entry.mjs` (the Node process, which exists
only to answer `/api/*` and render the two pages that accept input).
`npm start` runs that entrypoint.

`cliff.toml` and `CHANGELOG.md` are independent of the release
mechanism — the conventional-commit convention outlives whatever
consumes it.

## Serving contract

What the server in front of this must do. The repo is entitled to assert
it because the repo decides what gets emitted — but only to assert the
*contract*. Apache, nginx, Caddy, a CDN in front of any of them: how it
is expressed is the deployment's business, and nothing here should read
as though one of them is the way.

| Path | Handling |
| --- | --- |
| `/_astro/*` | Static file. `Cache-Control: public, max-age=31536000, immutable` — every filename is content-hashed (verified 2026-11-04: 0 unhashed of 420), so a stale cache is impossible and revalidation is wasted. |
| `/api/*` | Reaches the Node process. |
| `/.well-known/security.txt`, `/robots.txt` | Static file, `Content-Type: text/plain; charset=utf-8` (RFC 9116 requires it for `security.txt`). Prerendered, so the headers set in their `.ts` endpoints are never sent in production; the server chooses them. |
| `/manifest.webmanifest` | Static file, `Content-Type: application/manifest+json`, for the same reason. |
| `/speculation-rules.json` | Static file, `Content-Type: application/speculationrules+json`. A rule set loaded by header is ignored under any other type. |
| `/contact`, `/pots-migration` | Reaches the Node process — the only two pages with `prerender = false`, because they accept input. |
| everything else | Static file from `dist/client/`, served `Cache-Control: no-cache`. Unmatched paths should fall through to the Node process, so adding a dynamic route does not 404 until the server config catches up. |

Every HTML response also carries `Speculation-Rules: "/speculation-rules.json"`.
That is how Chrome and Edge learn to prerender a page while the pointer
rests on its link (`src/pages/speculation-rules.json.ts` says what is
excluded and why). By header rather than an inline `<script
type="speculationrules">`, because inline rules are code under the CSP.
Without the header nothing breaks: navigation is simply not instant.

`no-cache` on HTML is not `no-store`: the file is cached, and revalidated
before use. Against a `Last-Modified` or a working `ETag`, revalidation
is a 304 with no body — the bandwidth cost is a header exchange and the
benefit is that a release is visible the moment it lands. Check it with
a conditional request, not by reading the config: a validator that never
matches turns every revalidation into a full 200. Apache's compression
modules are the known case, suffixing the `ETag` of a compressed
response so the value a browser sends back never equals the file's;
`DeflateAlterETag Remove` and `BrotliAlterETag Remove` drop it there and
leave `Last-Modified` to do the job. Sent nothing, HTML falls to heuristic freshness, where a cache is
free to reuse a page for a fraction of its age without asking. An install
that completes in six seconds is then invisible for hours, which makes
the whole delivery path a guess.

The two dynamic pages are `no-store`, set by the pages themselves rather
than the server. They echo submitted values back into the form, so their
HTML contains a real person's name and contact details; that must not be
written to disk anywhere, and the app knows it whoever is serving it.

Two properties are worth stating, because both are easy to lose by
accident and neither is visible from the config alone:

**The immutable rule has to match the prefix Astro actually emits.**
That is `/_astro/`. A rule matching some other prefix is not a no-op —
it silently drops caching on every hashed asset, fonts and every
image variant included, on a site whose weight is almost entirely
images. This is precisely how it was wrong before: the rule still named
`/_next/static/`, inherited from the framework this site no longer uses.

**Routing everything to the Node process is the failure mode to avoid.**
It is what a single-process framework needs and what this one does not.
It costs the two properties the hybrid split exists to buy: static pages
that never touch Node, and a Node crash that takes down form submission
rather than the whole site.

**What the proxy forwards to Node.** `Host` as the browser sent it (or
`X-Forwarded-Host`), and `X-Forwarded-Proto: https`, set by the proxy
rather than passed through from the client. `security.allowedDomains` in
`astro.config.ts` trusts those for this site's own https origin, which
is what makes a no-JS form POST's `Origin: https://…` match the request.
**Do not rewrite `Origin`.** A proxy that turns it into `http://` works
with a build that ignores forwarded headers and breaks every no-JS
submission with one that trusts them.

Under the same trust, Astro takes the client's address from
`X-Forwarded-For`, and it takes the first value. So the proxy sets that
header from the connection rather than appending to one the client sent;
otherwise a sender names whatever address it likes to the spam-list
lookup (`src/lib/api/spam-list.ts`), which is the only thing that reads it.

**What the proxy limits.** A POST to any of the four paths that take a
submission (`/api/quote`, `/contact`, `/api/pots-audit`,
`/pots-migration`) is counted per client address, taken from the
connection, and the proxy refuses what is over the limit: a 429 with
`Retry-After` (RFC 6585), or a dropped request. A person sends a form
once, or again after fixing a field, so a limit of the order of ten in
ten minutes never reaches one. A script, sending 412 a second from one
machine against the built server, stops at the proxy instead of storing
every one and sending an email for each. The app does not count
addresses itself: the only address it has is the one this proxy
forwards, and the proxy has the connection. What the app limits is the
email, which a flood from many addresses would still reach: at most 50
notifications in any 24 hours (`src/lib/email/cap.ts`). Over the limit, the enhanced
form keeps what was typed and says the send failed; the plain form shows
the proxy's refusal, which only a script reaches.

The Node process needs `SQLITE_PATH` (absolute). It reads `HOST`/`PORT`,
`SPAM_LISTS_DIR` where the host keeps spam lists for it,
`HEALTH_MIN_FREE_MB`, and the mail settings (`SMTP_*`, `NOTIFY_EMAIL`);
`.env.example` says what each does. It is `node dist/server/entry.mjs`.
Nothing else about the machine — process supervision, TLS, DNS, where
the files live — belongs in this repository.

## Security headers the server must send

Stated here because the repo is what makes them satisfiable. The site can
be served under a strict policy only because it contains nothing that
needs an exception, and that is a property of the build:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self';
  img-src 'self'; font-src 'self'; connect-src 'self'; form-action 'self';
  frame-ancestors 'none'; base-uri 'none'; object-src 'none';
  upgrade-insecure-requests
Permissions-Policy: accelerometer=(), camera=(), geolocation=(), gyroscope=(),
  magnetometer=(), microphone=(), payment=(), usb=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

The last two isolate the site from other origins: a page this site opens,
or that opens it, gets no handle on its window, and no other site can
load its files into its own pages. Nothing here needs either: no popup
talks back, and nothing is meant to be embedded elsewhere. A link preview
or a crawler fetches from its own server, which neither header affects.
The one visible cost: an image search's full-size preview, which loads
the file from here inside its own page, falls back to its own thumbnail.

**No `'unsafe-inline'`, and keeping it that way is the repo's job.** Three
things would force one, and all three are currently zero across every
page including the two that render at request time: inline `<script>`
(scripts are emitted as files — `build.assetsInlineLimit: 0` in
`astro.config.ts`), inline `<style>`, and `style=` attributes.

Any of them would be blocked by the browser rather than by the build, or
"fixed" by weakening the policy, which is the sort of thing that gets
done in a hurry and never undone. So the build looks for all three
(`scripts/inline-code.ts`): `npm run check:bundles` fails a prerendered
page that has one, and `npm run check:forms` fails the two pages that
render at request time, including the re-render that echoes a failed
submission. JSON-LD is a data block, not code, and is allowed.

`frame-ancestors 'none'` supersedes `X-Frame-Options` for anything
current, and the two must agree — a browser reading only the older header
should not be told something laxer.

## Core vocabulary

- **Quote** — a "request a quote" submission from the main contact form. Schema in [`src/lib/api/quote.ts`](src/lib/api/quote.ts). Submitted through `submitQuote()` in [`src/lib/api/submit.ts`](src/lib/api/submit.ts), which both ways in call: `/api/quote` for JSON, and `/contact` itself for a no-JS form post.
- **POTS audit** — a "free phone-bill audit" submission from the `/pots-migration` landing page. Different schema ([`src/lib/api/pots-audit.ts`](src/lib/api/pots-audit.ts)), same destination row, submitted through `submitPotsAudit()` the same two ways (`/api/pots-audit`, `/pots-migration`).
- **`quotes` table** — single SQLite table that holds both kinds of submission. The `services` column distinguishes: the chosen services, comma-joined, for quote submissions, the literal string `"POTS Migration Audit"` for audit submissions. `notified_at` is when the row's notification reached the relay: NULL if it never did, including when the cap held it (`src/lib/email/cap.ts`), `'unknown'` for rows older than the column. Its schema is versioned: `getDb()` runs the migrations in `src/lib/db.ts` against `PRAGMA user_version`. A migration that has shipped is never edited; append a new one.
- **Problem Details** — the API error shape, per RFC 9457, `application/problem+json`. Validation failures via `zodError()` (422, type `VALIDATION_TYPE`, a tag URI rather than a path that would 404), a form its stamp refuses via `stampRefused()` (see `fill-time.ts`): sent faster than a person fills one in (422, type `TOO_SOON_TYPE`), or with a stamp missing or forged (422, `STALE_FORM_TYPE`), a body that cannot be read at all via `badRequest()` (400) or `contentTooLarge()` (413, over `BODY_LIMIT_BYTES`), an unsupported method via `methodNotAllowed()` (which sets `Allow`), an unclaimed path via `notFound()` from the `[...path].ts` catch-all, and `/_image` the same way, because the server makes no images (`src/lib/api/image-endpoint.ts`). Only the validation type and the stamp's two have a type of their own; every other response is `about:blank`, which means no more than its status. Four errors are NOT this shape and cannot be: a cross-site write is refused by Astro before middleware or routes run (`403 text/plain`); a URL that is not valid percent-encoded UTF-8 is refused by the Node adapter before Astro sees it (`400 text/plain`, "Bad request."), and a path still encoded after ten decodes by Astro before routing (an empty `400`); and an unhandled route fault returns the site's `500 text/html` — catching that is the blanket try/catch the guardrails forbid. `error.ts` records all four, with the measurement, and `check:forms` holds the 403 and both 400s to it. Server emits `{type, title, status, detail?, errors?}` via [`src/lib/api/error.ts`](src/lib/api/error.ts)'s `zodError()`, whose response body is annotated with the `ProblemDetails` type so a change to the shape fails the build. The client does **not** check it with zod: [`enhance.ts`](src/lib/forms/enhance.ts) reads the three fields it uses by hand, because validating in the browser would pull zod into a bundle that is otherwise about 5.4 KB in order to re-check a response this server just produced. See "Form patterns" below.

## Key paths

Pages are files. There is no router config, and no `(main)` group —
the URL is the path under `src/pages/`.

```text
src/
├── pages/                            # ROUTES. One file, one URL.
│   ├── index.astro  about.astro  contact.astro  privacy.astro   # contact takes its own no-JS POST
│   ├── services.astro  services/     # websites, software, managed-it (on ServicePage); linux, networking, security-cameras, windows
│   ├── work.astro  work/             # case studies: italesowell, pipetree, voip, bravo-farms
│   ├── pots-migration.astro          # the campaign landing page; takes its own no-JS POST
│   ├── 404.astro  500.astro          # error pages, prerendered to static HTML
│   ├── robots.txt.ts                 # generated from `site` in astro.config.ts
│   ├── manifest.webmanifest.ts       # generated, so icon paths cannot drift
│   ├── speculation-rules.json.ts     # hover-to-prerender rules, loaded by header (the CSP forbids inline)
│   ├── .well-known/security.txt.ts   # RFC 9116; Canonical from `site`, Expires computed per build
│   └── api/                          # prerender = false, like contact + pots-migration
│       ├── quote.ts                  # POST, JSON: submitQuote(); a form post is 307'd to /contact
│       ├── pots-audit.ts             # POST, JSON: submitPotsAudit(); a form post is 307'd to the page
│       ├── health.ts                 # GET/HEAD: would a submission be stored? → 200 or 503, naming the check;
│       │                             #   mail, unannounced leads and spam lists are advisory: "degraded", still 200
│       └── [...path].ts              # any other /api/ path: a Problem Details 404
├── components/                       # .astro, render to HTML at build time
│   ├── QuoteForm.astro  PotsAuditForm.astro
│   ├── Lightbox.astro                # <dialog> + scroll-snap viewer
│   ├── POTSLanding.astro             # hero, case study, FAQ, form
│   ├── LandingHeader.astro           # logo + call, no nav; the POTS page's header slot
│   ├── ServicePage.astro             # the frame of a service page: capabilities, approach, work, CTA
│   └── icons/                        # inline SVG, incl. icons/services/*
├── layouts/Base.astro                # <head>, canonical, and the frame: nav, <main id="main">, footer
├── lib/
│   ├── db.ts                         # better-sqlite3 singleton, the schema's migrations, the purge, the form key
│   ├── retention.ts                  # how long submissions and drafts are kept; /privacy states both
│   ├── business.ts                   # the business as structured data names it, and where it works
│   ├── services.ts  work.ts          # content catalogs: services (the quote form's options), case studies, projects in development
│   ├── photos.ts                     # other people's photos, each with the credit its licence requires (CreditedPhoto renders both)
│   ├── image-sizes.ts                # every image's `sizes`, derived from its container; images are <Picture>, AVIF + WebP
│   ├── forms/
│   │   ├── enhance.ts                # progressive enhancement; never erases input
│   │   ├── rules.ts                  # client rules mirroring the schemas
│   │   ├── limits.ts                 # field lengths, shared by the schemas and the client rules
│   │   └── our-domain.ts             # an address at the site's own domain, which the contact field refuses
│   ├── api/                          # submit.ts (the one submission path), error.ts (RFC 9457), the schemas,
│   │                                 #   one-line.ts (a single-line field's control characters, made a space),
│   │                                 #   fill-time.ts + form-stamp.ts (the signed form stamp), spam-list.ts,
│   │                                 #   image-endpoint.ts (/_image: a 404, since the server makes no images)
│   └── email/                        # mailer.ts (nodemailer; best-effort, logged on failure), relay.ts (SMTP_* settings),
│                                     #   cap.ts (at most 50 notifications in 24 hours)
├── emails/templates.ts               # HTML strings, escaped at every interpolation
├── scripts/                          # browser-side: reveal.ts, lightbox.ts, quote-form.ts, pots-audit-form.ts
├── styles/global.css                 # @theme tokens + the reveal rules
└── assets/                           # images processed by astro:assets

tests/                                # one file per property, each opening with
                                      # what it proves (never-erase, form-rules,
                                      # submit, relay, page-frame, ...)

(no docs/, packaging/, instrumentation.ts or sentry.*.config.ts — if a
sibling repo or an old memory says otherwise, the tree above is right)
```

## Form patterns (progressive enhancement + zod + Problem Details)

Both forms ([`QuoteForm.astro`](src/components/QuoteForm.astro) and
[`PotsAuditForm.astro`](src/components/PotsAuditForm.astro)) are plain
HTML `<form method="post">` that work with JavaScript disabled, then
get enhanced by [`enhance.ts`](src/lib/forms/enhance.ts).

**The rule that outranks the others: nothing ever erases what someone
typed.** Not on a validation failure, not on a server error, not on a
reload. There is exactly one assignment to `input.value` in the entire
codebase — restoring a saved draft, guarded to fields that are empty.
That is not a convention to uphold; it is the absence of a code path.

Two suites hold it, from opposite ends.
[`never-erase.test.ts`](tests/never-erase.test.ts) is structural and
proves no destructive path exists: exactly one `.value =` in the tree,
in the restore, guarded on an empty field; no `form.reset()`; no
`innerHTML`.
[`draft-persistence.test.ts`](tests/draft-persistence.test.ts) is
behavioural and proves the constructive half actually works — a draft
saves, comes back into a form built from scratch, restores checkbox
groups, refuses to overwrite live input, and shrugs off corrupt JSON —
and that it ends: cleared on a send, discarded unrestored past its age.

That split matters: losing input by erasing it and losing it by never
saving it cost the same, but only the first is loud. Every guard in
both was verified by breaking the behaviour and watching the right test
fail.

- Fields validate on blur, then continuously once touched. Validating from the first keystroke tells someone their email is invalid while they are still typing the `@`.
- Drafts persist to `localStorage` on input and survive a reload, a crash, or a closed tab. The data is the user's, kept on the user's machine, cleared on a successful submit — and discarded rather than restored once untouched for `DRAFT_DAYS` (`src/lib/retention.ts`, stated on /privacy), because on a shared machine a month-old draft is a stranger's name and number. Its age is kept under `<draftKey>:savedAt`, beside the draft rather than inside it, so a draft saved before ages existed still reads; it is stamped when restored.
- Errors render as sibling nodes next to the field. The form is never re-rendered, so the DOM the user is typing into is never replaced underneath them.
- On `!res.ok` the response is parsed as Problem Details and each `errors[]` entry is matched to its field by name. Unmatched or top-level failures render in a form-level `role="alert"`.
- Client rules live in [`rules.ts`](src/lib/forms/rules.ts), hand-written and deliberately more permissive than the schema, so the browser never rejects something the server would have accepted. [`tests/form-rules.test.ts`](tests/form-rules.test.ts) proves the two agree in both directions, including field-set equality — it already caught two fields missing from the POTS rules.
- Validation is structural, not stylistic: a field that accepts one shape says so and checks it, and a field that accepts anything does not pretend otherwise. `contact` asks for a phone or an email, "whichever you'd rather we use", and means it, so it has a length limit and no format. It refuses one thing, an address at the site's own domain (`src/lib/forms/our-domain.ts`): that is never the visitor's, ad senders give one, and no spam list will name it. A constraint is stated on the field before it can be failed. And a single-line field keeps to one line: each run of control characters in a name, business or contact is stored and emailed as one space (`src/lib/api/one-line.ts`), while the form is echoed back as it was sent.
- a11y baseline: `aria-required`, `aria-invalid` toggled dynamically, `aria-describedby` linking input → error node. Chip groups are `<fieldset><legend>` around native checkboxes sharing one `name`, so the browser aggregates them into an array with no script involved.

## Route handler pattern

One submission path, two ways in. [`submit.ts`](src/lib/api/submit.ts)
does the work once: the zod schema, the form's stamp, the insert, and
the best-effort email, which says when the sender is on the host's spam
lists. The API route
and the page both call it, so they cannot disagree about what is
valid, too soon or stored. A form sent within seconds of being
served is refused rather than dropped, because a person can be that
fast. The stamp is signed with a key the database holds, so it cannot
be backdated or made up. It is not spent and does not expire, so a page
restored from memory sends; `fill-time.ts` says why.

```ts
// src/pages/api/quote.ts: the enhanced path, JSON in and out.
export const prerender = false; // six opt out: the four api routes + the two input pages

export const POST: APIRoute = async ({ request, clientAddress }) => {
  // A plain form post belongs to the page, which can re-render the form.
  // 307, not 303, so the browser repeats the POST with its body and the
  // page takes the submission.
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) {
    return new Response(null, { status: 307, headers: { Location: "/contact" } });
  }

  const outcome = await submitQuote(await readSubmission(request, ["services"]), {
    ip: clientAddress, // for the spam-list lookup, and nothing else
  });
  if (outcome.kind === "unreadable") return outcome.status === 413 ? contentTooLarge() : badRequest();
  if (outcome.kind === "invalid") return zodError(outcome.failure); // 422, RFC 9457
  if (outcome.kind === "refused") return stampRefused(outcome.reason); // too soon or stale
  return new Response(JSON.stringify({ success: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
};
```

```astro
---
// src/pages/contact.astro: the no-JS path. The form posts to its own page.
if (Astro.request.method === "POST") {
  const outcome = await submitQuote(await readSubmission(Astro.request, ["services"]), {
    ip: Astro.clientAddress,
  });
  if (outcome.kind === "unreadable") {
    errors = { "(root)": unreadableMessage(outcome.status) }; // nothing was read to echo
    Astro.response.status = outcome.status;
  } else if (outcome.kind === "invalid") {
    ({ values, errors } = outcome); // re-rendered into the form; never in a URL
    Astro.response.status = 422;
  } else if (outcome.kind === "refused") {
    ({ values } = outcome); // its stamp too: kept if only early, replaced if stale
    errors = { "(root)": PAGE_MESSAGE[outcome.reason] };
    Astro.response.status = 422;
  } else return Astro.redirect("/contact?sent=1", 303);
}
---
```

Genuine errors propagate: there is no top-level try/catch. The email
send keeps its own, inside `submit.ts`, because the row is already saved
by then and SMTP being down must not turn a captured lead into a 500.
A send the relay accepted stamps the row's `notified_at`; one that
failed, or never happened because mail is off, leaves it NULL, and
`/api/health` counts those. At most 50 go out in any 24 hours
(`src/lib/email/cap.ts`), counted from `notified_at`: past that a row is
saved and held, not emailed, and one notice a day says notifications
have paused. Nothing is refused, so the cap costs no lead.

Logs name a submission by its row id, never by what was typed. With
mail off, development prints the would-be email so the forms can be
worked on without a relay; production prints the id and nothing else.

## Commands

```bash
npm run dev                       # astro dev
npm run preview                   # serve the built output
npm run build                     # astro build → dist/client (static) + dist/server (/api and the two input pages)
npm start                         # node dist/server/entry.mjs (after build)
npm run typecheck                 # astro check — sees .astro templates, which tsc alone does not
npm test                          # vitest run
npm run lint                      # eslint (code, css) + markdownlint (md) + actionlint (workflows)
npm run format                    # prettier --check
npm run format:fix                # prettier --write
npm run ci                        # check:pins + check:install-scripts + lint + typecheck + format + test + build + check:bundles + check:forms
npm run check:bundles             # every prerendered page: JS budget, no inline code, its own title and description; and no image shipped that nothing uses
npm run check:forms               # both forms, no JS, against the built server on a scratch database
npm run release                   # build the release tarball into dist-release/ (what Release runs)
npm run check:release -- <tarball> # unpack a release, check its manifest, run check:forms in it (linux-x64)
npm run lint:actions              # actionlint over .github/workflows
npm run clean                     # rm dist, dist-release, .astro, the caches in node_modules, .eslintcache
npm run check:pins                # .nvmrc and engines.node agree (also in pre-push)
npm run check:install-scripts     # every dependency install script is approved or denied (also in pre-push)
```

## Code style & conventions

- Prettier: 100 col, double quotes, trailing commas, semicolons.
- TypeScript `strict` plus `noUncheckedIndexedAccess`: an index into an array or record is possibly `undefined`, so a guard has to be one the compiler can see. The scripts are TypeScript too, which Node 24 runs directly by stripping the types (`astro.config.ts` is TypeScript as well, loaded through Vite), so `erasableSyntaxOnly` is on: nothing that needs compiling (enums, namespaces, parameter properties) passes the typecheck. Where Node runs a file itself, in the scripts and what they import, a relative import names its `.ts` file. Only `eslint.config.js` and `.commitlintrc.js` stay JavaScript, because loading those as TypeScript needs a dependency.
- ESLint flat config with type-aware rules (`recommendedTypeChecked`). `req.json()` returns `any` — always parse through a zod schema.
- Path alias: `@/*` → `src/*`.
- **Conventional Commits**, as `@tylervigario/commitlint-config` defines them. `.commitlintrc.js` only extends it, and it is installed from GitHub, since it is not on npm. It takes the conventional parser, accepts `feat` and `fix` always and the nine starter types beside them, in any case, refuses GitHub's `Revert "…"` title (`revert: …` passes), lets through unchecked only what git writes on a branch (merges, `fixup!`), and has no style rules: no length limits, no case rules. The line the types draw is **did the artifact change**, because the version names a tarball: `feat` (minor bump), `fix` / `revert` / `perf` / `refactor` / `build` (patch bump), all six in the changelog; `ci` / `docs` / `test` / `chore` / `style` reach no artifact, so no bump and no changelog entry. The bump matrix lives in `cliff.toml`'s `commit_parsers`, which ignore case as commitlint does: a case-sensitive parser skipped a `Feat:` commit, so it neither bumped nor reached the changelog.
- Husky hooks: `pre-commit` runs `astro sync` (the generated types ESLint's type-aware rules read) → `lint-staged` (plus a Windows guard that re-stages what the formatters changed, for files staged whole only, so a hunk left unstaged is never committed) → `typecheck` → `test`; `commit-msg` runs `commitlint`; `pre-push` enforces the `<type>/<slug>` branch-name convention, then `check:pins` → `check:install-scripts` → `lint:actions` → the lockfile's coverage (`gh actions-lock --verify-local`, reported as skipped where the extension is not installed) → `typecheck` → `lint:js` → `lint:md` → `format` (all three over the whole tree) → `test` → `build` → `check:bundles` → `check:forms`. Local is a superset of the gate: everything `ci.yml` checks is checked here first, except the dev-server smoke test, which needs a disposable machine, the release-artifact check, which needs the registry and runs only where the artifact does (linux-x64), and the lockfile's check of each pin against upstream, which needs the network. CodeQL's analysis and the pull-request title check run on GitHub only.
- `CHANGELOG.md` is regenerated from commits by git-cliff at release time — never hand-edit. Fix the commit message, not the changelog. (Because `ci`/`docs`/`test`/`chore`/`style` are skipped, a regeneration drops those entries — the changelog reflects what changed in the artifact, not every commit. One parser list drives the changelog **and** `--bumped-version`, so a type cannot be recorded without also bumping; that coupling is why "every commit in the changelog" is not on the table. It ships inside the release tarball, so it is read on the host, not only on GitHub.)

## Git + PR workflow

Hard rules. These mirror pipetree's; they exist because violating them produced concrete, hard-to-undo damage in the sibling repos.

- **No direct commits to `main`.** Always branch first — `git branch --show-current` before any commit; if it says `main`, `git checkout -b <type>/<slug>` first. The release workflow's `chore(release)` commit is the only thing that lands directly on `main`.
- **Linear-only `main`, no force-push.** Rebase is the workflow. If a pull created a merge commit, fix it (reset + rebase + re-apply) rather than merging.
- **Type = release impact, not change-nature.** The *type* carries "does this change the artifact" — `feat` `fix` `revert` `perf` `refactor` `build` do and bump; `ci` `docs` `test` `chore` `style` cannot and do not. The *scope* carries "where in the codebase." A bug fix inside CI infrastructure is `ci:` (no release), not `fix(ci):` (would bump patch).
- **PR titles MUST be conventional.** Squash-merge uses the PR title as `main`'s commit message, so a non-conventional title pollutes `main` and breaks the release pipeline that walks commits to drive bumps. Enforced by [`.github/workflows/commit-convention.yml`](.github/workflows/commit-convention.yml), which reuses `.commitlintrc.js` as the single source of truth, and which lints every commit that lands on `main` too: the merge dialog can change a squash subject after the title passed.
- **Branch names match `<type>/<slug>`** — same type vocabulary as commitlint, plus `integration` for multi-PR series. Enforced by `.husky/pre-push`. Bypass once with `git push --no-verify`; don't make a habit of it.
- **Never force-push a closed PR's branch.** GitHub permanently locks reopen with "branch was force-pushed or recreated." If a force-push is needed, confirm the PR is currently OPEN first (`gh pr view <n> --json state`).
- **PR numbers are permanent.** When `gh pr reopen` / `gh pr edit` fails on the right PR, STOP and ask — never fall back to `gh pr create` for the same body of work, which burns a PR number on a duplicate.
- **Empty commits drop on rebase-update.** `git commit --allow-empty` + GitHub's rebase-update silently drops the commit and auto-closes the PR. Make the commit non-empty, or use merge-update.

### Multi-PR series

A change spanning 2+ PRs needs the series-as-shipped to be what you tested, not the per-PR view (per-PR green ≠ series-as-shipped green).

- **Predictable upfront**: branch `integration/<slug>` off `main`; sub-PRs target the integration branch (each still gets full CI via `pull_request`). The closing `integration/<slug>` → `main` PR is the release unit.
- **Not predictable upfront**: control the release boundary with *when you dispatch*. Releases are `workflow_dispatch`, never triggered by a merge, so intermediate PRs merge with their honest types and nothing ships until Release is run after the series coheres. Don't retype an intermediate PR to dodge a bump: `chore:` misrecords a change to the artifact, and `refactor:` bumps anyway.

Don't introduce a permanent `develop` branch — the ceremony outweighs the benefit for a single-prod app. Integration branches are short-lived and per-series; `main` stays trunk.

## Environment

- **Dev**: the Node major in `.nvmrc`, on any OS. `npm run dev`, `preview` and `start` load `.env.local` themselves (Node's `--env-file-if-exists`); Astro does not put it into `process.env`, so running `astro dev` directly leaves `SQLITE_PATH` unset.
- **Prod**: runs a published release, which is not necessarily the tip of `main` — check the deployed `RELEASE` file for the version and commit rather than assuming. Installing, supervising and fronting the process are the host's concerns and are configured there, not here.

## Guardrails — things that break correctness if ignored

- **`SQLITE_PATH` must be absolute.** [`getDbPath()`](src/lib/db.ts) rejects a missing or relative value when the first request opens the database. `/api/health` opens it, so a deploy checks that endpoint rather than treating a listening port as a working app; static pages keep serving either way. Don't default it, don't make it optional, don't fall back to cwd.

  This was a `runtime-config.ts` module, a `required-env.json` list and a shape test — 99 lines guarding one `path.isAbsolute` call, sized for the five env vars the Next era had. The rule is worth keeping; the framework around it was not.

  It ran nowhere at all between the Astro migration and 2026-09-02: the call lived in Next's `instrumentation.ts`, that file was deleted, nothing replaced it, and the docs kept promising the check for weeks. If you move the call, prove it still fires by booting with the variable unset.
- **actionlint runs in `pre-push`, so a broken workflow no longer reaches CI to be discovered.** It is a devDependency, `@kjanat/actionlint`, the maintained fork, since the original stopped releasing at 1.7.12: each platform's binary is a package of its own, so `npm ci --ignore-scripts` installs it and every clone runs the version CI runs, with nothing to skip. shellcheck, which it runs over every `run:` block, is not on npm that way: it is found on PATH, and reports SKIPPED rather than failing where a developer does not have it, while CI requires it. That leniency is for developers who never touch `.github/`; it is not cover for the person editing the workflow, who should confirm the shell checks actually ran.
- **A workflow names each action by its release tag, and `.github/workflows/actions.lock` holds the commit.** The repository's `workflow-lockfile` Actions policy refuses to start a workflow the lockfile does not record, and that run ends in a startup failure that names nothing; the `Actions lockfile` job names what is missing. So adding or editing a workflow, or any `uses:`, means running `gh actions-lock` and committing what it writes. The lockfile is never edited by hand. Dependabot regenerates the entry of an action it bumps. The setup action is called as `uses: $/.github/actions/setup`, the same-repository form the lock tool follows into; it does not follow `./…`, and refuses a local action that uses others.

- **Prettier does not format `.astro`, and that is a decision, not an oversight.** `prettier-plugin-astro` rewrites rendered HTML rather than only source — it injects whitespace inside elements, turning `<a>Services</a>` into `<a> Services </a>`. Measured here: 4 built pages changed on default settings, 8 on `htmlWhitespaceSensitivity: "strict"`. A formatter that alters output cannot be run unattended. `.astro` is in `.prettierignore`; those files are still linted by `eslint-plugin-astro` and typechecked by `astro check`. If you add the plugin, diff `dist/client` before and after and look at what moved.
- **`HOST`, not `HOSTNAME`.** `@astrojs/node` reads `HOST` and `PORT`. `HOSTNAME` — which the Next-era env template documented — is read by nothing and fails silently. Unset, the server listens on `localhost:4321`.
- **Don't wrap route handlers in top-level try/catch.** A blanket catch turns a real fault into a generic 500 and drops the stack, which is the difference between a fixable report and "the form is broken sometimes." Let errors propagate; the adapter logs them with the stack intact. A catch is legitimate only where it names one failure and has its own answer to it: the email send, because the row is already saved by then and SMTP being down must not fail a submission that actually succeeded; the form key at render (`src/lib/api/form-stamp.ts`), so a page whose database will not open still shows the phone number and email; and an unreadable spam list, which is skipped and logged.
- **Nothing under a week old is installed.** `.npmrc` sets `min-release-age=7`, so `npm install` and `npm update` resolve only versions public for a week, whoever runs them; Dependabot's cooldown is the same week, two for a major, and neither holds back a security update. `npm ci` installs the lockfile as it is. When a fix is genuinely needed sooner, name the package in `min-release-age-exclude` for that install rather than deleting the window.
- **Bump Node across both pins together.** `.nvmrc` names the exact version CI installs, through setup-node's `node-version-file`, and `package.json#engines.node` its major, which npm checks at install. Exact, because setup-node takes the first match in the runner's tool cache: given a major alone, a job runs whichever version the runner image carries, and the Node a release is built on changes with no commit. The release's `RELEASE` file records the one that ran. `npm run check:pins` holds the two to one Node, in the gate's "Node pins agree" job and before every push.
- **`better-sqlite3` is a native module.** Named in [`runtime-externals.ts`](runtime-externals.ts), which `astro.config.ts` hands to `vite.ssr.external`, so the SSR build resolves it at runtime instead of trying to bundle it. Since v13 it is built on the N-API, so the prebuilt binary published with the package is ABI-stable across Node majors — bumping Node no longer invalidates the binding, which it did up to v12. Binaries for eight platforms ship inside the package; anywhere else its install script compiles from source, so a toolchain is needed there. npm 12 runs that script only if `package.json#allowScripts` approves it, so the approval is pinned to the reviewed version, and a version bump fails `check:install-scripts` until someone reviews the new version's script and re-approves it (`npm install-scripts approve better-sqlite3`). The script is npm's, not the package's: since 13.0.2 better-sqlite3 declares none and sets `gypfile: false`, which npm ignores on an install from the lockfile (npm/cli#9837), so the approval is live though the package's own `package.json` says otherwise. Do not remove it on reading that file; `scripts/check-install-scripts.ts` has the measurement. CI and the release install with `--ignore-scripts` regardless: the script compiles nothing where a prebuild exists, so tests and the tarball load the same published binary.
