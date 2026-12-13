/** A catalog id from a URL segment: a positive integer, else `null`. */
export function parseId(raw: string): number | null {
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : null;
}
