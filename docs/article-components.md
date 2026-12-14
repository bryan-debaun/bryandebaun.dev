# Components in articles

Article bodies are Markdown, stored in the database and rendered by `ArticleBody`. Beyond plain Markdown, a body can use a small, fixed set of components: **callouts** and **library cards**. They're written as Markdown *directives* ([`remark-directive`](https://github.com/remarkjs/remark-directive)), not MDX, so nothing in a body ever runs as code (#203).

The first half of this page is for writing articles. The second half explains how it works and how to add a component.

## Writing

### Callouts

A callout is a box set apart from the text, with a title. Its content is ordinary Markdown: paragraphs, lists, links, code and library cards.

```md
:::note
Read the first chapter **before** this.
:::

:::warning[Spoilers ahead]
The ending is discussed below.
:::
```

| Directive | Default title | Look |
|---|---|---|
| `:::note` | Note | Accent-coloured border and tint |
| `:::warning` | Warning | Strong border, muted background |

- **Title:** `[...]` right after the name replaces the default title. An empty `[]` keeps the default.
- **Closing:** a callout ends at the next `:::` line. **If you forget to close it, it runs to the end of the article.**
- **Nesting:** to put one callout inside another, give the outer one more colons:

  ```md
  ::::note
  Outer text.

  :::warning
  Inner text.
  :::
  ::::
  ```

- **Attributes:** `{...}` after a callout's name is accepted and ignored.

### Library cards

A card links to an entry in the library and shows what the library knows about it.

```md
::book{id=82}

::movie{id=7}

::game{id=5}
```

| Directive | Links to | Shows |
|---|---|---|
| `::book{id=…}` | `/books/<id>` | Title, authors · year published, rating |
| `::movie{id=…}` | `/movies/<id>` | Title, year released, rating |
| `::game{id=…}` | `/games/<id>` | Title, platform · year released, rating |

- **The id** is the number in the entry's URL (`/books/82` → `id=82`): a positive whole number, without leading zeros. `::book{#82}` is the same card: it's the short form of `id`, and the visual editor saves cards that way.
- **Own line:** a card must be on a line by itself. Inside a sentence (`see ::book{id=82} here`), the text stays as typed. A card can also be a list item, or sit inside a callout.
- **Labels and other attributes:** a `[label]` or extra attributes (`::book[My favourite]{id=82 size=large}`) are accepted and ignored. The card always shows the library's own title.
- **Limit:** an article looks up at most **24** distinct entries. A card past that renders nothing. Repeating the same card doesn't count twice.

#### What a card shows, and when

| Where | What the card shows |
|---|---|
| The published page, entry found | Title, details, rating |
| The published page, no such entry, or the library couldn't be read | **Nothing.** The card is left out, and the rest of the article renders normally. A failed read is logged as `article card: library read failed`. |
| The visual editor | A block with the card's kind and id, and the line "Shows Book #82 from the library on the published page." It doesn't look the entry up. |

**Updating:** card details are part of the article page, so they update when the page does. That's within 5 minutes (ISR), or right away through `POST /api/revalidate` with the article's slug. Changing a book's rating doesn't refresh articles that show it.

### Typos and other directives

Anything written as a directive that isn't one of the above shows **as the text you typed**, so a mistake is visible on the page rather than silently missing. That covers:

- **an unknown name:** `:::tip`, `::chart{…}`, `::album{id=3}`;
- **a known name used the wrong way:** `::note` (a callout needs three colons), `:::book`;
- **a card without a valid id:** `::book`, `::book{id=abc}`, `::book{id=082}`.

Colons in ordinary prose are left alone: times (`10:30`), ratios (`3:1`), emoji codes (`:smile:`) and `word:word`.

## How it works

```mermaid
flowchart LR
  body[(Article body)] --> parse["remark-parse<br/>+ remark-gfm<br/>+ remark-directive"]
  parse --> plugin["remarkArticleDirectives<br/>known → element<br/>unknown → source text"]
  plugin --> sanitize["rehype-sanitize<br/>articleSanitizeSchema"]
  sanitize --> components["ArticleBody components<br/>aside → Callout<br/>div[data-library] → LibraryCard"]
  body --> collect["collectLibraryRefs"] --> lookup["libraryEntriesFor<br/>(page, server)"] --> components
```

1. **Parse.** `ArticleBody` runs `react-markdown` with `remark-gfm`, then `remark-directive`, which parses `:::name`, `::name` and `:name` into directive nodes.
2. **Map** (`remarkArticleDirectives` in `src/lib/article-directives.ts`):
   - a `note` or `warning` container becomes `<aside data-callout="note" data-title="…">`;
   - a `book`, `movie` or `game` leaf with a valid `id` becomes `<div data-library="book" data-id="82">` with no children;
   - **every other directive is replaced by its exact source text**, sliced from the original body by the node's position.

   The directive's own attributes are never copied onto the element. Only the values the plugin sets are.
3. **Sanitize.** `articleSanitizeSchema` is GitHub's default schema plus exactly `aside[data-callout ∈ {note, warning}, data-title]` and `div[data-library ∈ {book, movie, game}, data-id = positive integer]`. There's no `rehype-raw`, so raw HTML in a body never becomes elements, and these attributes can only come from step 2.
4. **Render.** The `aside` and `div` component overrides in `ArticleBody` render `Callout` and `LibraryCard` (`src/components/ArticleBlocks.tsx`) when they see those attributes, and plain elements otherwise.

**Card data** is looked up before rendering, not by the card itself, so `ArticleBody` stays synchronous and renders anywhere. The editor's round-trip tests rely on that: they render its output and the stored body with it and compare the two.

- The article page (`src/app/writing/[slug]/page.tsx`) calls `libraryEntriesFor(body)` (`src/lib/services/article-library.ts`).
- That uses `collectLibraryRefs` to parse the body with the same directive syntax, removes duplicates, caps them at 24, and reads each entry through the server reads in `src/lib/catalog/server.ts`.
- The result is a map keyed `"<kind>:<id>"`, passed as `<ArticleBody library={…}>`.
- `LibraryCard` reads its entry from that map:
  - **found:** the card;
  - **`library` given but no entry:** nothing;
  - **`library` not given:** a placeholder ("Book #82"). Since #202 the editor has no preview, so only tests render it this way; it stays as the safe default.

### Adding a component

**A new kind of library card** (say `::album`):

1. Add it to `LIBRARY_PATHS` in `src/lib/article-directives.ts`. The plugin and the sanitize schema both read from it.
2. Add its case to `entryFor` in `src/lib/services/article-library.ts` (the read and the detail line), and its noun to `NOUN` in `src/components/ArticleBlocks.tsx`.
3. Add tests next to the existing ones, and a row in the table above.

**A new kind of component** (say `::chart`):

1. Teach `remarkArticleDirectives` to map it to an element with a few `data-*` properties, validating each value there. Anything that doesn't validate should fall through to source text.
2. Allow that element and those attributes in `articleSanitizeSchema`, with the narrowest values that work (a list or a pattern, not just a name).
3. Render it from a component override in `ArticleBody`, and only when the attributes are present.
4. If it needs data:
   - look the data up on the page, like `libraryEntriesFor`, and pass it in;
   - give it a block in the visual editor (a `DirectiveDescriptor` in `src/components/admin/MarkdownEditor.tsx`). Without one it shows as a generic directive block;
   - make a failed lookup render nothing rather than fail the page.
5. Test the happy path, the fallback to source text, and that unexpected attributes are dropped.

## Why directives and not MDX

MDX is code: compiling bodies from the database would mean running whatever they contain on the server, which [ADR 0005](adr/0005-db-backed-articles.md) moved away from. The usual runtime compiler, `next-mdx-remote`, is archived anyway. Directives keep bodies as data. The renderer decides what each name means, and the sanitize schema enforces that nothing else gets through.

## In the visual editor

The admin editor (#202, [ADR 0008](adr/0008-article-visual-editor.md)) shows callouts and cards as blocks, and its toolbar has **Callout** and **Card** buttons to insert them:

- **A callout** is a box with a kind (note or warning) and a title field; its contents are edited in place. The title is the `[label]`: leave it empty for the default.
- **A card** is a row with a kind and an id, and says which entry it will show. Cards are saved as `::book{#82}`.
- **Any other directive** (a typo, an unknown name) shows as a generic block, and is saved back as it was.

Its round-trip tests (`src/components/admin/__tests__/MarkdownEditor.roundtrip.test.tsx`) hold every fixture in `__tests__/fixtures/markdown/` to rendering the same page before and after a load and save, and to saving the same text a second time.
