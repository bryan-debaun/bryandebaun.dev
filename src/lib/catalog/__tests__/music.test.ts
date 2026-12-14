import { describe, expect, it } from 'vitest';
import { byRelease, isWebUrl, spotifyUrl } from '../music';

describe('spotifyUrl (#205)', () => {
    it('links a stored id to its open.spotify.com page', () => {
        expect(spotifyUrl('album', '6GjwtEZcfenmOf6l18N7T7')).toBe(
            'https://open.spotify.com/album/6GjwtEZcfenmOf6l18N7T7',
        );
        expect(spotifyUrl('artist', '4Z8W4fKeB5YxbusRsdQVPb')).toBe(
            'https://open.spotify.com/artist/4Z8W4fKeB5YxbusRsdQVPb',
        );
    });

    it('links nothing that is not a bare id', () => {
        expect(spotifyUrl('album', undefined)).toBeUndefined();
        expect(spotifyUrl('album', '')).toBeUndefined();
        expect(spotifyUrl('album', '../../evil')).toBeUndefined();
        expect(spotifyUrl('album', 'javascript:alert(1)')).toBeUndefined();
    });
});

describe('isWebUrl', () => {
    it('accepts http and https only', () => {
        expect(isWebUrl('https://radiohead.com')).toBe(true);
        expect(isWebUrl('http://x.y')).toBe(true);
        expect(isWebUrl('javascript:alert(1)')).toBe(false);
        expect(isWebUrl('data:text/html,x')).toBe(false);
    });
});

describe('byRelease', () => {
    it('oldest first, undated last by title, without changing the input', () => {
        const albums = [
            { title: 'Zeta', releasedAt: undefined },
            { title: 'Kid A', releasedAt: '2000-10-02' },
            { title: 'Alpha', releasedAt: undefined },
            { title: 'OK Computer', releasedAt: '1997-05-21' },
        ];
        expect(byRelease(albums).map((a) => a.title)).toEqual([
            'OK Computer',
            'Kid A',
            'Alpha',
            'Zeta',
        ]);
        expect(albums[0].title).toBe('Zeta');
    });
});
