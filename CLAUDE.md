@AGENTS.md

# CLAUDE.md

Guidance for Claude Code in **bryandebaun.dev**: Bryan's personal site and
library UI. Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, pnpm,
deployed on Vercel. The `@AGENTS.md` import above is written by `next dev`: it
says to read the bundled Next docs before relying on memory, because Next 16
changed APIs.

## Commands

```bash
pnpm dev                 # next dev (Turbopack)
pnpm build               # scripts/build.ts: dev-deps check, then next build --turbopack
pnpm exec tsc --noEmit   # typecheck (the build typechecks too)
pnpm lint                # ESLint, the only linter
pnpm format              # Biome, formatter only, src/ only
pnpm format:check        # what CI runs
pnpm test                # Vitest unit tests (jsdom)
pnpm visual:test         # Playwright visual + a11y (tests/visual)
pnpm test:integration    # Playwright integration + BDD; needs `pnpm build` first
pnpm test:bdd            # the BDD project alone
pnpm storybook           # component explorer on :6006
pnpm storybook:docker    # story screenshots + axe, in the Playwright image (--update rewrites baselines)
pnpm content:checks      # remark, cspell, link check, icon checks
pnpm env:pull            # .env.local from Doppler (docs/secrets-doppler.md)
```

One test file: `pnpm exec vitest run path/to/file.test.ts`.

## Where the data comes from

Nothing about the library lives in this repo. Books, authors, movies, games,
creators, articles, bets and the résumé all come from the **MCP server**
(`bad-mcp.onrender.com`, the `mcp-server` repo) through
`@bryandebaun/mcp-client`, the client that repo publishes to npm.

- `createApi(userToken?)` in `src/lib/mcp.ts` is the only way to make a client.
  Without a token it sends `MCP_API_KEY` (public reads). With a Supabase JWT it
  sends the JWT and moves the key to `X-Mcp-Api-Key` (admin writes).
- The client package is pinned exactly. Server API changes arrive as a
  Dependabot bump of it; never hand-edit or vendor it. A stale untracked
  `packages/mcp-client/` folder may exist locally: it is not used.
- Browser code never calls the MCP server. Client components call this app's
  routes: `/api/mcp/*` for public reads, `/api/admin/*` for writes.

### The catalog layer (`src/lib/catalog`, `src/components/catalog`)

Books, authors, movies, games and creators share one layer (#163, #170):

| File | Role |
| --- | --- |
| `lib/catalog/server.ts` | Server reads (`listBooks`, `getMovie`, ...). `server-only`. Lists throw on failure or a malformed body; single reads return `null` on 404. |
| `lib/catalog/routes.ts` | Route handler factories: `adminRoutes()` (guard, body/id checks, error mapping) and `publicListRoute` / `publicItemRoute`. |
| `lib/catalog/client.ts` | Browser fetches to the routes above, for any kind. |
| `lib/catalog/useCatalog.ts` | TanStack Query hook. Deletes are optimistic; create and update wait, then refetch. |
| `components/catalog/CatalogTable.tsx`, `CatalogForm.tsx`, `CatalogDetail.tsx` | The generic table, create/edit dialog and detail layout. |
| `components/catalog/{books,movies,games,creators}.tsx` | One `CatalogKind` config per kind: columns, form fields, request mapping. |

Route files are one line each, `export const POST = bookRoutes.POST`. Keep
that form: the BDD coverage test finds methods by matching
`export const|function <METHOD>` in each route file.

**Adding a kind:** reads in `server.ts`; an `adminRoutes()` entry in
`routes.ts`; route files under `api/mcp/<kind>` and `api/admin/<kind>`; a kind
file in `components/catalog`; a detail page and `error.tsx`; a tab on
`/media` and `/admin`; and rows in `features/admin-guard.feature`.

### Everything else

Articles, bets, the résumé, résumé requests and users predate the catalog
layer. Each still has one path per direction (#163):

- **Server:** a `server-only` module in `src/lib/services` is the only code
  that calls the MCP client for that resource. Pages call it directly; the
  `/api/admin/*` route handlers call it after `requireAdmin()` and stay thin
  (guard, parse, call, map errors).
- **Browser:** `src/lib/repositories` fetches the `/api/admin/*` routes, and
  `src/lib/hooks` wraps those in TanStack Query.

`adminApi()` and `readJsonObject()` (`src/lib/admin-api.ts`) are the shared
pieces: a client acting as the signed-in admin (their JWT plus the gateway
key), and a body parser that answers `null` for anything that isn't a JSON
object (the route then answers 400). The catalog, articles and bets use
them; the résumé and résumé-request services take the user's token as an
argument instead, which is the same path written differently.

### Failures are not empty lists (#164)

- Server reads throw an `UpstreamError` (`src/lib/upstream-error.ts`), and each
  data route has an `error.tsx` that renders `DataLoadError`. Never catch a
  failure and render "nothing here yet".
- Route handlers answer through `upstreamErrorResponse()`
  (`src/lib/api-error.ts`): the upstream 4xx/5xx status, else 502, with an
  `{ error }` body.
- Prerendered pages wrap reads in `withBuildFallback()`
  (`src/lib/build-phase.ts`), so a build without MCP access still succeeds.
  Only use it on routes that revalidate.

### Auth

Supabase Auth. Admin routes call `requireAdmin()` and admin pages call
`requireAdminPage()` (`src/lib/auth-guard.ts`), first thing. The admin role
is read from `app_metadata`, never from the user-editable `user_metadata`.

### Admin AI (`src/lib/ai`)

The admin "Suggest" buttons (#188) call Claude through `POST /api/admin/ai/suggest`.
`client.ts`, `stream.ts` and `errors.ts` are the shared, `server-only`
foundation: one Anthropic client (`ANTHROPIC_API_KEY`, or an `ant auth login`
profile locally), a streamed answer as NDJSON (`events.ts`), and API failures
mapped to 503/429/502. A mode is a prompt builder on top: prose suggestions are
`prose.ts` (request + validation, shared with the browser) and
`prose-prompt.ts`. Send only the field being edited, never private data such
as the résumé's `privateContact`.

The bet assistant (#104, `POST /api/admin/ai/bet`, "Ask the assistant" on
`/admin/bets`) is the second mode and the only one with tools. `bet-agent.ts`
runs a manual tool loop: `bet-tools.ts` offers the MCP server's read-only odds
routes (mcp-server#259) as strict Claude tools, called server-side with the
gateway key, so no credential goes to Anthropic. The final answer is
structured output (`bet-proposal.ts`, validated on both ends), because Opus 5.5
can't be forced to call a tool. Guardrails: 8 tool rounds, then a soft token
budget or a 240 s deadline, after which the next request sends `tool_choice:
none` to make the model answer; 400k tokens processed is a hard stop. The
proposal only prefills `BetForm` as an AI-assisted bet: nothing is saved
without the admin submitting it. EV is computed from the estimated
probability and the price, not taken from the model.

### Lumisona (`/lumisona`)

Writes English in an invented ink script (#233). Everything about the script
comes from the published `@bryandebaun/lumisona` package; its sources don't
belong in this repo. `GET /api/lumisona` turns text into sounds
(`src/lib/lumisona/translate.ts`, `server-only`), and the browser draws them.
The 3 MB dictionary is imported as text through `turbopack.rules` in
`next.config.ts` (`vitest.config.ts` does the same for tests). Don't read it
from `node_modules` at run time: file tracing leaves out pnpm's links, so that
works locally and fails on Vercel.

`GET /api/lumisona/speech` reads text aloud (`speak.ts`) with IMS Toucan's
model, run by `onnxruntime-node`. The model won't keep to the tones, so
`pitch.ts` sets them afterwards. Its 190 MB of files are in the
`lumisona-voice-1` GitHub release: `pnpm voice:fetch` (which `dev`, `test` and
`build` run first) downloads them to the ignored `voice/model/`, and
`voice/model.json` holds their checksums. `voice/README.md` says how to make them
again. Accents are listed in `accents.ts`. That one function is near Vercel's
usual 250 MB limit, so the project sets `VERCEL_SUPPORT_LARGE_FUNCTIONS=1`,
which raises it to 5 GB.

## Tests

| Layer | Where | Notes |
| --- | --- | --- |
| Unit | `src/**/__tests__`, Vitest + Testing Library | Mock `@/lib/mcp` (`createApi`) and `server-only`, not the network. |
| Visual + a11y | `tests/visual`, `scripts/a11y` | Baselines cover `/`, `/about` and `/writing`. The pages audited for a11y are listed in `scripts/a11y/pages.ts`. |
| Components | `src/**/*.stories.tsx`, `tests/components` | Every story is screenshotted (light and dark) and checked with axe from the static Storybook build. Baselines are Linux renders: make them with `pnpm storybook:docker --update`, never natively. The `Storybook` workflow runs in the same image. |
| Integration | `tests/integration` | Runs against a production build and **writes to the live MCP server**, cleaning up after itself. Skips when the `E2E_*` secrets are absent. |
| BDD | `features/*.feature`, playwright-bdd | Compiled into the integration config as the `bdd` project. `src/app/__tests__/bdd-coverage.test.ts` fails if an admin route or page has no row in the guard features. |

`src/app/writing/__tests__/page.test.tsx` can time out under full-suite load
and pass alone.

## Lint and format

ESLint (`eslint-config-next`, including the React Compiler hook rules) is the
linter. Biome only formats, and only `src/`. The bulk reformat is listed in
`.git-blame-ignore-revs`. Casting through `unknown` is a lint error
(`no-restricted-syntax`) outside tests and scripts: narrow the value instead.

TypeScript is 7 (#165): `tsc` and `next build`'s type check (Next's TypeScript
CLI mode, the default since 16.5) both run the native compiler. TypeScript 7 has
no classic compiler API, which typescript-eslint still loads, so `.pnpmfile.cjs`
gives the typescript-eslint packages TypeScript 6 as their own dependency (and
drops `eslint-config-next`'s copy of their peer range). Delete that file once
typescript-eslint supports TypeScript 7; `pnpm peers check` will then pass
without it.

## CI

Only `build` (`ci.yml`: build with its typecheck, unit tests, lint, format
check) is required. The a11y/visual, Lighthouse, content and integration workflows are
path-filtered, and a new push cancels a PR's superseded runs (integration
queues instead). Dependabot runs get their own secrets: `MCP_API_KEY` must also
exist under the repo's **Dependabot** secrets.
