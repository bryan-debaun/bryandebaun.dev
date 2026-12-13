import 'server-only';
import type { ProseAction, ProseField, SuggestRequest } from './prose';
import type { TextModeRequest } from './stream';

/**
 * The prose mode: one stable system prompt, and a user turn built from the
 * field, its context, the text and the request.
 */

const SYSTEM = `You are the writing assistant in the admin area of Bryan DeBaun's personal website. Bryan asks you to work on one field of his own writing: an article, an article summary, or part of his résumé.

Reply with the replacement text only. No preamble, no explanation, no surrounding quotes or code fences. Your whole reply is shown to Bryan as a proposed replacement for the field, which he accepts or discards.

Keep Bryan's voice and point of view. Do not add facts, numbers, names, employers, dates or claims that are not in the text or the context he gives you. If a request needs information you don't have, write around the gap rather than inventing it. When the field is Markdown, keep its structure, links, image syntax and code blocks intact.`;

/** What each field is, and the form its text must keep. */
const FIELD_GUIDANCE: Record<ProseField, string> = {
    'article-body':
        'The body of a blog article, in Markdown. Keep headings, lists, links, images and code blocks as Markdown.',
    'article-summary':
        'The summary of a blog article, shown in article lists and link previews. One or two sentences of plain text, no Markdown.',
    'resume-summary':
        'The professional summary at the top of a résumé. Plain text, two to four sentences, written without "I".',
    'resume-work-summary':
        'A one- to three-sentence description of one role on a résumé. Plain text, written without "I".',
    'resume-highlights':
        'The bullet points for one role on a résumé, one per line, with no bullet characters. Start each with a strong verb, keep each to one line, and keep any metrics that are given.',
    'resume-project-description':
        'A short description of one project on a résumé. Plain text, one to three sentences.',
};

const ACTION_REQUEST: Record<Exclude<ProseAction, 'custom'>, string> = {
    tighten:
        'Tighten this: cut filler and repetition and make the sentences clearer and more direct. Keep the meaning, and keep it no longer than it is.',
    proofread:
        'Fix spelling, grammar and punctuation only. Change nothing else: keep the wording, structure and formatting as they are.',
};

/** Longer fields get more room; every cap includes thinking. */
const MAX_TOKENS: Record<ProseField, number> = {
    'article-body': 32_000,
    'article-summary': 2_000,
    'resume-summary': 2_000,
    'resume-work-summary': 2_000,
    'resume-highlights': 4_000,
    'resume-project-description': 2_000,
};

export function buildProsePrompt(req: SuggestRequest): TextModeRequest {
    const request =
        req.action === 'custom'
            ? (req.instruction ?? '')
            : ACTION_REQUEST[req.action];

    const parts = [`<field>\n${FIELD_GUIDANCE[req.field]}\n</field>`];
    if (req.context) {
        parts.push(
            `<context>\nBackground only. Do not rewrite this.\n\n${req.context}\n</context>`,
        );
    }
    if (req.text.trim() === '') {
        parts.push(
            '<text>\nThe field is empty: write it from scratch.\n</text>',
        );
    } else {
        const scope = req.partial
            ? 'This is a selected passage from the field. Reply with the replacement for this passage only.\n\n'
            : '';
        parts.push(`<text>\n${scope}${req.text}\n</text>`);
    }
    parts.push(`<request>\n${request}\n</request>`);

    return {
        system: SYSTEM,
        prompt: parts.join('\n\n'),
        // Proofreading and tightening are routine; drafting from an
        // instruction benefits from more thought.
        effort: req.action === 'custom' ? 'medium' : 'low',
        maxTokens: MAX_TOKENS[req.field],
    };
}
