import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    convertNote,
    convertVault,
    type Note,
    slugify,
    splitFrontmatter,
} from '../convert';
import { readVault } from '../vault';

const vault = path.join(__dirname, 'fixtures', 'vault');

const note = (content: string, notePath = 'Note.md'): Note => ({
    path: notePath,
    content,
});
const convert = (body: string, links: [string, string][] = []) =>
    convertNote(
        note(`---\npublish: true\n---\n${body}`, 'Title.md'),
        new Map(links.map(([name, slug]) => [name, { slug }])),
    );

describe('splitFrontmatter', () => {
    it('reads YAML frontmatter and returns the rest', () => {
        const { data, body } = splitFrontmatter(
            '---\npublish: true\ntags: [a]\n---\nHello\n',
        );
        expect(data).toEqual({ publish: true, tags: ['a'] });
        expect(body).toBe('Hello\n');
    });

    it('treats a note without frontmatter as having none', () => {
        expect(splitFrontmatter('Just text').data).toEqual({});
    });

    it('reports bad YAML instead of throwing', () => {
        const { data, error } = splitFrontmatter('---\npublish: [\n---\nx');
        expect(data).toEqual({});
        expect(error).toBeTruthy();
    });

    it('handles Windows line endings', () => {
        expect(
            splitFrontmatter('---\r\npublish: true\r\n---\r\nHi').data,
        ).toEqual({ publish: true });
    });
});

describe('slugify', () => {
    it('makes lowercase ASCII slugs', () => {
        expect(slugify('Thoughts on Café Culture!')).toBe(
            'thoughts-on-cafe-culture',
        );
    });
});

describe('convertNote', () => {
    it('starts the body with the title as an H1', () => {
        expect(convert('Body').article.body).toBe('# Title\n\nBody\n');
    });

    it('keeps an H1 the note already has', () => {
        expect(convert('# Own heading\n\nBody').article.body).toBe(
            '# Own heading\n\nBody\n',
        );
    });

    it('removes %% comments %%, inline and across lines', () => {
        const { body } = convert('Keep %%secret%% this\n\n%%\nmulti\n%%\nend')
            .article;
        expect(body).not.toContain('secret');
        expect(body).not.toContain('multi');
        expect(body).toContain('Keep  this');
    });

    it('links to published notes and keeps others as text', () => {
        const { article, warnings } = convert(
            'See [[Other]], [[Other|alias]], [[Other#Some Part]] and [[Hidden]].',
            [['Other', 'other']],
        );
        expect(article.body).toContain(
            'See [Other](/writing/other), [alias](/writing/other), [Other](/writing/other#some-part) and Hidden.',
        );
        expect(warnings).toEqual(['[[Hidden]] is not published: kept as text']);
    });

    it('reads the escaped pipe Obsidian writes in tables', () => {
        expect(
            convert('| [[Other\\|alias]] |', [['Other', 'other']]).article.body,
        ).toContain('| [alias](/writing/other) |');
    });

    it('turns callouts into note and warning directives', () => {
        const { body } = convert(
            '> [!tip] Short\n> Line one\n> Line two\n\n> [!danger]\n> Careful',
        ).article;
        expect(body).toContain(':::note[Short]\nLine one\nLine two\n:::');
        expect(body).toContain(':::warning\nCareful\n:::');
    });

    it('leaves plain blockquotes alone', () => {
        expect(convert('> quoted').article.body).toContain('> quoted');
    });

    it('drops embeds and query blocks with a warning', () => {
        const { article, warnings } = convert(
            'A ![[image.png]] B\n\n```dataview\nLIST\n```\nC',
        );
        expect(article.body).not.toContain('image.png');
        expect(article.body).not.toContain('LIST');
        expect(warnings).toEqual([
            'dropped a dataview block',
            'dropped embed ![[image.png]]',
        ]);
    });

    it('unwraps ==highlights==', () => {
        expect(convert('An ==important== word').article.body).toContain(
            'An important word',
        );
    });

    it('leaves fenced and inline code exactly as written', () => {
        const code = '```\n[[Link]] %%c%% ==h==\n> [!note]\n```';
        const { body } = convert(`${code}\n\nand \`[[inline]]\``).article;
        expect(body).toContain(code);
        expect(body).toContain('`[[inline]]`');
    });

    it('takes title, slug, summary and tags from the frontmatter', () => {
        const { article } = convertNote(
            note(
                '---\npublish: true\ntitle: A Title\nslug: Custom Slug\ndescription: Short\ntags: "#one, two"\n---\nx',
            ),
            new Map(),
        );
        expect(article).toMatchObject({
            title: 'A Title',
            slug: 'custom-slug',
            summary: 'Short',
            tags: ['one', 'two'],
        });
    });
});

describe('convertVault', () => {
    it('converts only notes marked publish: true', () => {
        const { converted, skipped, errors } = convertVault(readVault(vault));
        expect(errors).toEqual([]);
        expect(skipped).toBe(1);
        expect(converted.map((c) => c.article.slug).sort()).toEqual([
            'garden-notes',
            'on-learning-in-public',
        ]);
    });

    it('converts the fixture vault as expected', () => {
        const { converted } = convertVault(readVault(vault));
        const first = converted.find(
            (c) => c.article.slug === 'on-learning-in-public',
        );
        expect(first?.article.tags).toEqual(['learning', 'writing']);
        expect(first?.article.body).toMatchInlineSnapshot(`
          "# On Learning in Public

          Writing a thing down is how I find out whether I understand it.

          :::note[The short version]
          Publish the notes, not the conclusions.
          :::

          See [my notes on gardens](/writing/garden-notes) and A Private Journal.

          \`\`\`md
          Code keeps its [[wikilinks]] and %% comments %% as written.
          \`\`\`
          "
        `);
        expect(first?.warnings).toEqual([
            '[[A Private Journal]] is not published: kept as text',
            'dropped embed ![[diagram.png]]',
        ]);
    });

    it('refuses two notes with the same slug', () => {
        const { converted, errors } = convertVault([
            note('---\npublish: true\nslug: same\n---\na', 'A.md'),
            note('---\npublish: true\nslug: same\n---\nb', 'B.md'),
        ]);
        expect(converted).toHaveLength(1);
        expect(errors).toEqual(['B.md: slug "same" is taken by A.md']);
    });
});
