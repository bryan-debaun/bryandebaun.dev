import 'server-only';
import Anthropic from '@anthropic-ai/sdk';

/**
 * The admin AI foundation (#188): one Anthropic client, server-side only.
 *
 * Credentials come from the environment: `ANTHROPIC_API_KEY` on Vercel, or
 * an `ant auth login` profile on a developer machine. Neither ever reaches the
 * browser; client components call `/api/admin/ai/*`, never the API.
 */

/** The model every admin AI mode runs on. */
export const AI_MODEL = 'claude-opus-5-5';

let client: Anthropic | undefined;

/**
 * The shared client, built on first use. Building it never throws for missing
 * credentials: that surfaces as a `CredentialsError` when a request is made,
 * which `aiErrorResponse` turns into a 503.
 */
export function getAnthropic(): Anthropic {
    client ??= new Anthropic();
    return client;
}
