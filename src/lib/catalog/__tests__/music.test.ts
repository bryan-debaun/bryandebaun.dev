import { describe, expect, it } from 'vitest';
import {
    albumLookupQuery,
    byRelease,
    formatLength,
    isSpotifyAlbum,
    isWebUrl,
    spotifyUrl,
} from '../music';

describe('album lookups (mcp-server#284)', () => {
    it('asks by release group, barcode or Spotify album, by the id shape', () => {
        const group = 'B1392450-e666-3926-a536-22c65f834433';
        expect(albumLookupQuery(` ${group} `)).toEqual({
            musicbrainzId: group,
        });
        expect(albumLookupQuery('634904-032425')).toEqual({
            upc: '634904-032425',
        });
        expect(albumLookupQuery('5vkqYmiPBYLaalcmjujWxK')).toEqual({
            spotifyId: '5vkqYmiPBYLaalcmjujWxK',
        });
    });

    it('knows a Spotify album id, URI or link', () => {
        const id = '5vkqYmiPBYLaalcmjujWxK';
        expect(isSpotifyAlbum(id)).toBe(true);
        expect(isSpotifyAlbum(`spotify:album:${id}`)).toBe(true);
        expect(isSpotifyAlbum(`https://open.spotify.com/album/${id}`)).toBe(
            true,
        );
        expect(
            isSpotifyAlbum(`https://open.spotify.com/intl-de/album/${id}?si=x`),
        ).toBe(true);
        expect(isSpotifyAlbum(`https://open.spotify.com/artist/${id}`)).toBe(
            false,
        );
        expect(isSpotifyAlbum('in rainbows')).toBe(false);
    });
});

describe('formatLength', () => {
    it('reads like a player: minutes and seconds, hours when there are some', () => {
        expect(formatLength(238120)).toBe('3:58');
        expect(formatLength(62_000)).toBe('1:02');
        expect(formatLength(3_723_000)).toBe('1:02:03');
        expect(formatLength(0)).toBe('0:00');
        expect(formatLength(null)).toBeUndefined();
        expect(formatLength(-1)).toBeUndefined();
    });
});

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
