# bryandebaun.dev

Personal website for **Bryan DeBaun** — built with Next.js, TypeScript, and Tailwind CSS.

## Local development

```bash
pnpm install
pnpm run dev
```

This repo uses **pnpm** (pinned via the `packageManager` field). If you don't have it, enable it with `corepack enable pnpm`.

Open [http://localhost:3000](http://localhost:3000).

To see the loading states on a fast connection, set `MCP_DEV_DELAY_MS` (e.g. `3000`) in `.env.local` and restart `pnpm run dev`: every call to the MCP server then waits that long first. It is ignored in production builds. Throttling the network in the browser's dev tools works too, for the page loads themselves.

Note: the `build` script enforces `NODE_ENV=production` to ensure consistent production builds even when a system-level `NODE_ENV` differs. Use `pnpm run dev` for development runs.

### Authentication feature flags

- `NEXT_PUBLIC_ENABLE_PASSKEYS` — set to `true` to enable the **experimental** passkey (WebAuthn) UI: a "Sign in with a passkey" button on `/login` and `/register`, plus passkey management (add / list / rename / delete) on `/account`. When unset (the default, including CI), all passkey UI is hidden and email/password, magic-link, and social login are unaffected. Passkeys are strictly additive and never a sole credential (see `docs/adr/0006-auth-modernization-social-passkeys.md`). The passkey ceremony only works on the production origin (`https://bryandebaun.dev`), not on `localhost` or preview deploys.

## Troubleshooting

### Missing devDependencies when NODE_ENV is set to `production`

If you have `NODE_ENV=production` set at the system or user level, `pnpm` may skip installing `devDependencies` which are required for local builds (for example `tsx`). If `pnpm run build` prints an error about missing packages, fix it by running:

```bash
pnpm install --prod=false
```

Or install the missing packages directly:

```bash
pnpm add -D tsx
```

## Fonts & Typography

This site uses **Inter** for body/UI text and **Orbitron** for display/headings. Fonts are loaded via Next.js' `next/font` helper in `src/app/layout.tsx` and the typographic tokens (font-family and type scale) are defined in `src/styles/tokens.css` and applied in `src/app/globals.css`.

To update fonts:

- Prefer `next/font` usage in `src/app/layout.tsx` (`Inter` / `Orbitron`) for automatic subsetting and preload.
- If self-hosting is required, add WOFF2 subsets to `public/fonts/` and update `layout.tsx` and the ADR in `docs/adr/0001-choose-fonts.md`.
- Update `src/styles/tokens.css` to adjust the type scale or fallbacks.

## Deployment

This project is designed for deployment to Vercel. Connect your GitHub repo in Vercel and add the custom domain (`bryandebaun.dev`) after DNS is configured.

## Content checks & CI (Issue #17) 🔧

This repository includes content quality tooling and a CI job to run checks on PRs and pushes to `main`:

- Tools: `remark` (lint), `cspell` (spell-check), `markdown-link-check` (link validation)
- Run locally: `pnpm run content:checks` (runs linters, spell-check, and link checks)
- Configs: `.remarkrc.json`, `cspell.json`, `.markdown-link-check.json`
- CI workflow: `.github/workflows/content-checks.yml` runs checks on pull requests and pushes to `main`

If a new word is flagged by `cspell`, add it to `cspell.json` under `words`.

### Markdown doc linting

Plain Markdown docs (`README.md`, `docs/**/*.md`) are linted by the `remark` CLI via `pnpm run lint:content`, configured in `.remarkrc.json`. This config intentionally contains **only** plain-Markdown plugins (`remark-frontmatter` + the lint preset).

> Requires `remark-frontmatter` v5+ (it depends on `mdast-util-frontmatter` v2, compatible with the `unified@11`/`mdast` v2 stack). Pinning the older v4 reintroduces the `Cannot set properties of undefined (setting 'value')` parser crash — see Issue #22.

## Accessibility & visual regression 🧭✅

The repository includes a small Playwright-based audit script used in CI to capture accessibility reports and full-page screenshots for visual review.

- Run locally: `pnpm run a11y:local -- --url http://localhost:3000 --outDir artifacts/a11y` (the script will capture `/`, `/about`, and `/writing` by default)
- CI: `pnpm run a11y:ci` is wired into the `a11y-visual.yml` workflow and uploads artifacts for per-PR review
- The script writes screenshots, `axe` results, touch-target reports, and optional Lighthouse HTML per viewport and theme. Use these artifacts for visual diffing or to triage accessibility issues.

## Storybook & component visual tests 🧩

Components can be explored in isolation in [Storybook](https://storybook.js.org) (#62), and every story is a visual and accessibility test.

- `pnpm storybook` serves the explorer on <http://localhost:6006>. The toolbar switches between the light and dark themes; the Accessibility panel runs axe on the open story.
- **Adding a story:** put `Thing.stories.tsx` next to `Thing.tsx` (see `src/components/Card.stories.tsx`). Give it fixed example data: no network, no dates that change. Wrap it in a context provider when it needs one (`Header.stories.tsx` provides `AuthContext`); `next/navigation` and `next/link` are mocked by `@storybook/nextjs-vite`, and a story sets the path with `parameters.nextjs.navigation.pathname`.
- **Tests:** `tests/components/stories.playwright.ts` screenshots every story from the static build, in light and dark, and fails on any axe violation. No list to keep: a new story is covered when it lands. Tag a story `no-visual` to leave it out.
- **Baselines** live in `tests/components/__screenshots__`. Fonts and anti-aliasing differ between operating systems, so they are rendered in the Playwright Docker image, the same one the `Storybook` workflow runs in. With Docker running:
  - `pnpm storybook:docker` checks the stories against the baselines;
  - `pnpm storybook:docker --update` rewrites them. Review the changed PNGs in the PR before committing.
- `pnpm storybook:build` and `pnpm storybook:test` run the same steps natively (after `pnpm playwright:install`); on Windows or macOS expect the screenshots to differ.

## Articles (DB-backed) 📄

Articles are stored in the database behind the **MCP server's Articles API**, written as Markdown, and rendered at request time with ISR (see ADR `docs/adr/0005-db-backed-articles.md`). The frontend:

- Fetches via `src/lib/services/articles.ts` (`listPublishedArticles()` / `getArticleBySlug()`), which call the generated client through `createApi()`. Public reads request **published** articles only.
- Renders the Markdown `body` with `react-markdown` + `remark-gfm` + **`rehype-sanitize`** in `src/components/ArticleBody.tsx`. DB content is sanitized — there is no `dangerouslySetInnerHTML` or `new Function` on article bodies. The renderer strips a single leading `# H1` so the page's canonical title is not duplicated.
- Lists/details (`/writing`, `/writing/[slug]`), the sitemap, and `rss.xml` all source from the same API. Drafts live DB-side, so there is no client-side `private` filtering.

### Components in an article

Article bodies can use a fixed set of components, written as Markdown directives (`remark-directive`), not MDX: nothing in a body runs as code (#203).

```md
:::note
A callout, with **Markdown** inside. `:::warning` too; `:::note[Title]` sets the title.
:::

::book{id=82}
```

- `::book{id=…}`, `::movie{id=…}` and `::game{id=…}` show a card for that library entry: its title, authors or platform, year and rating, linking to its page. The article page looks the entries up before rendering (`src/lib/services/article-library.ts`). An entry the library doesn't have, or one that can't be read, shows nothing.
- Anything else written as a directive (an unknown name, a card without a numeric `id`) shows as the text you typed, so a typo is visible on the page.
- The admin editor (`/admin/articles/…`) is visual: it reads and writes the Markdown, shows these components as blocks, and can switch to the Markdown source (ADR `docs/adr/0008-article-visual-editor.md`, #202).
- The syntax lives in `src/lib/article-directives.ts`, which also extends the sanitize schema with exactly the elements and attributes these components need.

The full reference, covering every option, what shows when, and how to add a component, is in [docs/article-components.md](docs/article-components.md).

### Publishing without a redeploy

The writing routes use ISR (`export const revalidate = 300`). For instant updates, `POST /api/revalidate` revalidates `/writing` (and `/writing/<slug>` when a `slug` is in the JSON body). The old `/philosophy` URLs redirect to `/writing` (`next.config.ts`). It is secret-protected:

- Set `REVALIDATE_SECRET` in the environment. If it is unset, the endpoint returns **503** (disabled).
- Callers present the secret via the `x-revalidate-secret` header or a `?secret=` query param; otherwise **401**.

## Contributing — editing content ✍️

1. **Page copy** (home, about, projects): edit the corresponding `src/app/**/page.tsx` on a branch off `main`.
2. **Philosophy articles:** authored/published through the Articles API (admin editor — see issue #88), not via repo files.
3. **Résumé:** edit the content live in the admin editor at `/admin/resume` (content lives in the MCP `Resume` singleton — ADR 0007 Phase 3), then regenerate the gated PDF with `pnpm resume:pdf` (a dev/prod server must be running).
4. **Lint before pushing:** `pnpm run lint` (ESLint) and `pnpm run content:checks` (remark + cspell + link-check for Markdown docs).
5. **Open a PR.** CI runs build, lint, content checks, tests, and the a11y/visual suite. If `cspell` flags an intentional word, add it to `cspell.json`.

## Notes

- CI runs on push and PRs and performs build, lint, content checks, tests, and the a11y/visual suite.

### Logo and icons

- The wolf mark has one master, [`brand/wolf.svg`](brand/wolf.svg): a `silhouette` path and a `details` path (ear, eye and Ω). Edit it, then run `pnpm icons:generate` and commit what changes. That regenerates:
  - `src/components/brand/wolf-paths.ts`, used by the inline `<WolfMark />` in the header and footer;
  - `src/app/icon.svg` (tab favicon, light/dark aware), `src/app/favicon.ico` and `src/app/apple-icon.png`, which Next serves through its file conventions;
  - `public/icons/icon-192.png`, `icon-512.png` and `icon-maskable-512.png`, listed by the web manifest in `src/app/manifest.ts`.
- `pnpm verify:icons` (part of `content:checks`) fails if the manifest lists a missing file or lacks the 192/512 and maskable icons.
- If an installed PWA shows a stale icon, Chrome is caching the manifest: clear the site's data, then re-install.
- CI runs `pnpm run verify:no-omega` to prevent re-introducing references to the legacy `omega` icon assets.

## GitHub API access

For some pages (like the Projects listing) this site can fetch repository metadata from the GitHub API. To increase API rate limits and avoid unauthenticated throttling in CI or development, you can optionally set a `GITHUB_TOKEN` in your environment (e.g., `.env.local`). The helper used by the site honors `GITHUB_TOKEN` when present and will fetch with ISR-style caching (24h by default).

Example `.env.local` (do NOT commit):

```
GITHUB_TOKEN=ghp_your_personal_access_token_here
```

In CI, prefer using the built-in `secrets.GITHUB_TOKEN` or a minimal-scope PAT stored in your provider secrets (Vercel/GitHub Actions).
