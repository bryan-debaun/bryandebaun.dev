# ADR 0008 — MDXEditor as the article editor, Markdown stays the stored format

Date: 2026-12-14

Status: Accepted (2026-12-14)

## Context

The admin article editor was a Markdown textarea at half width, with a live preview beside it (#202). The aim is a visual editor that **still stores Markdown**: the public page renders Markdown safely (`ArticleBody`), Claude reads and writes it well, and no editor locks the content in. No MDX ([ADR 0005](0005-db-backed-articles.md)).

The two candidates were **MDXEditor** (Lexical, with mdast underneath) and **Tiptap** (ProseMirror, with the official `@tiptap/markdown` extension). No independent comparison of their Markdown round-trips exists, so a spike decided it.

## The spike

Every stored article, plus fixtures for each hard case, was loaded into each editor and serialized back, then serialized again. The fixtures were:
- nested and mixed lists;
- GFM tables with alignment;
- fenced code;
- images, including `#themed` pairs;
- inline links, autolinks and bracketed text;
- soft line breaks, emphasis styles and thematic breaks;
- the #203 directives (callouts with a title, cards inside a callout).

Four things were measured:
- **exact:** the first round-trip comes back byte-identical;
- **lines:** how many lines change;
- **HTML:** the site's render pipeline (GFM plus directives, with each directive's name and attributes kept) produces the same HTML;
- **stable:** a second round-trip changes nothing.

MDXEditor ran with `toMarkdownOptions: { bullet: '-', emphasis: '*', rule: '-' }`, the style the articles already use. Tiptap ran with StarterKit, TableKit, Image and Markdown.

| Input | MDXEditor lines / HTML / stable | Tiptap lines / HTML / stable |
|---|---|---|
| `cptsd` (15.5 KB) | 5 / same / yes | 9 / same / yes |
| `soccer-expected-effort` (26.7 KB) | 21 / same / yes | 21 / same / yes |
| directives | 6 / same / yes | 4 / **different** / yes |
| tables | 12 / same / yes | 15 / same / **no** |
| nested lists | 2 / same / yes | 2 / same / yes |
| links | 2 / same / yes (see below) | 4 / same / yes |
| code, images, soft breaks, misc | ≤ 5 / same / yes | ≤ 5 / same / yes |

Neither editor is byte-exact on the first load. What changed, by editor:
- **MDXEditor:**
  - pads GFM tables into aligned columns;
  - escapes `[` in bracketed prose;
  - writes a card's id in directive shorthand (`::book{id=82}` → `::book{#82}`, which parses to the same `id`);
  - drops the final newline;
  - adds a blank line before a heading that directly follows a list.
- **Tiptap:**
  - escapes a callout's `[title]` (`:::warning\[Spoilers ahead\]`), which **breaks the directive**, because Tiptap has no directive support;
  - writes `&` in headings as `&amp;`;
  - turns autolinks into `[url](url)`;
  - adds blank lines around tables that keep growing on each pass.

MDXEditor parses as MDX unless told otherwise:
- **Default settings:** an autolink (`<https://…>`) is a parse error, and an **HTML comment is dropped without an error**.
- **With `suppressHtmlProcessing`:** autolinks become ordinary links, and any HTML (comments included) is a parse error instead.

The public page renders neither HTML nor comments (no `rehype-raw`).

Accessibility: the content area's `aria-label` goes through MDXEditor's `translation` function, so it can be set. One "toggle menu" button keeps a fixed English label.

## Decision

**MDXEditor**, configured as follows:
- **`toMarkdownOptions: { bullet: '-', emphasis: '*', rule: '-' }`**, to match the stored articles.
- **`suppressHtmlProcessing`**, so anything it can't represent is a parse error, not a silent drop.
- **On a parse error, the editor opens the body as source** (the old textarea) and says why. It never shows an empty editor that could overwrite the body.
- **Ignore the initial normalization:** a load-time `onChange` (`initialMarkdownNormalize`) doesn't count as an edit. An article opened and saved without changes keeps its exact bytes.
- **Keep the final newline** the stored bodies have.
- **Callout and card blocks:** custom directive editors render callouts as titled blocks and cards as placeholders (#203). `ArticleBody` already reads `{#82}` as `id=82`.

A **source toggle** keeps the textarea one click away, together with its upload, drop and paste handling and its assistant integration.

## Consequences

- **First edit normalizes:** the first visual edit of an older article reformats its tables and escapes bracketed prose once. The rendered page is unchanged (the spike's HTML check), and after that the body is stable.
- **Card ids:** cards saved from the visual editor use `::book{#82}`. Both forms are documented in `docs/article-components.md`.
- **No preview column:** the visual editor is the preview, so the body takes the full width and the side-by-side preview is gone. Cards show as blocks rather than as the published card, because the editor can't look entries up.
- **Bundle size:** MDXEditor and Lexical are large, so they load only on the admin editor routes, client-side (`next/dynamic`, `ssr: false`).
- **The assistant** (`SuggestControl`) limits a change to the selection via `getSelectionMarkdown()` when that passage occurs exactly once in the body, and otherwise works on the whole body. Showing suggestions inline as tracked changes is left for later.
