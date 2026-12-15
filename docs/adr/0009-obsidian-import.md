# ADR 0009: Obsidian notes become articles through a one-way import

- **Status:** Accepted (prototype)
- **Date:** 2026-12-15
- **Issue:** #10

## Context

Notes are written in Obsidian: a vault is a folder of Markdown files, with
Obsidian's extensions on top. #10 asks whether they can be reused as site
content, or as a source something can query.

What a vault holds, and what the site can say:

| Obsidian | What it is | The site's article dialect |
| --- | --- | --- |
| Frontmatter ("Properties") | YAML between `---` lines | Article fields: `title`, `summary`, `tags`, `slug` |
| `[[Note]]`, `[[Note\|text]]`, `[[Note#Heading]]` | Links by note name | Plain Markdown links |
| `![[file]]` | Embeds an image, PDF or another note | Images are uploaded to the `article-assets` bucket (`/api/admin/upload`) |
| `> [!type] Title` | Callouts, a dozen types | `:::note` and `:::warning` directives |
| `%% … %%` | Comments, hidden when reading | Nothing: they're private |
| `==text==` | Highlights | No equivalent; the sanitizer strips `<mark>` |
| ` ```dataview ` | Queries from the Dataview plugin | Nothing: generated, not written |

Articles live in the database behind the MCP server's Articles API (ADR
0005), not in this repo, and are edited in the admin editor (ADR 0008).

## Options

1. **Import notes into the repo at build time** (Markdown or MDX files). This
   undoes ADR 0005: content back in git, and a redeploy for every edit.
2. **Obsidian Publish, or a vault-to-site generator such as Quartz.** Both build
   a second site from the vault. Easy, but it isn't `/writing`: a separate look,
   URLs, RSS and search, and no admin editor.
3. **A one-way import into the Articles API.** Convert the notes that opt in
   to the article dialect and create or update articles. The vault stays the
   place to write; the site stays the place to publish.
4. **An Obsidian plugin** with a "Publish to bryandebaun.dev" command. The
   nicest workflow, but a plugin to build, release and keep credentials in.
   It would wrap the same conversion as option 3.
5. **Sync from a server** (watch a synced vault and import on change).
   Obsidian Sync has no API, so the vault would have to live on a server too.
   Too much machinery for a handful of notes.

For the "queryable knowledge source" half of #10: community plugins such as
Local REST API, with an MCP server in front, already let Claude search and
read a vault on the desktop. That needs nothing from this site or from the
MCP server, so it is left to them. A server-side tool that takes Obsidian
Markdown was also rejected: the server's Articles API is format-agnostic, and
the conversion belongs with the client that knows the dialect.

## Decision

Option 3, as a CLI in this repo (`scripts/obsidian`, `pnpm obsidian:import`):

- **Opt-in.** Only a note whose frontmatter says `publish: true` is
  converted. A vault is private by default, and nothing leaves it unasked.
- **Drafts.** A new article is created as a draft; an existing one (matched by
  slug) is updated in place and keeps its status. Publishing stays a step in
  the admin editor, and the import never deletes.
- **Dry run by default.** Without `--apply` it only reports what it would do;
  `--out` writes the converted Markdown for review.
- **Lossy only with a warning.** Comments are always removed. Links to notes
  that aren't published, embeds and Dataview blocks are dropped (keeping link
  text) and listed, so nothing private or broken goes through as raw syntax.
  Code is left exactly as written.

`--apply` signs in as an admin with a Supabase email and password, as the
integration suite does, and writes through the generated client.

## Consequences

- An article can now have two sources: an edit made in the admin editor is
  overwritten by the next import of its note. The vault wins; edit there.
- Embeds don't work yet. Next step if the import gets used: upload each
  embedded image to `article-assets` (as `/api/admin/upload` does) and point
  the Markdown at its public URL.
- If the CLI sees regular use, option 4 can wrap `convert.ts` as it is.
