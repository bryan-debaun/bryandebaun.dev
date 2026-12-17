/**
 * The accents the voice can speak in: about the 20 most spoken languages among
 * those the voice was trained on, and Italian. To add another, find its number
 * by its ISO 639-3 code in IMS Toucan's
 * Preprocessing/multilinguality/iso_lookup.json.
 */
export const ACCENTS = {
    eng: { name: 'English', id: 1709 },
    arb: { name: 'Arabic', id: 334 },
    ben: { name: 'Bengali', id: 592 },
    fra: { name: 'French', id: 1809 },
    deu: { name: 'German', id: 1448 },
    hau: { name: 'Hausa', id: 2172 },
    hin: { name: 'Hindi', id: 2211 },
    ind: { name: 'Indonesian', id: 2414 },
    ita: { name: 'Italian', id: 2450 },
    jpn: { name: 'Japanese', id: 2574 },
    cmn: { name: 'Mandarin', id: 1250 },
    mar: { name: 'Marathi', id: 3547 },
    por: { name: 'Portuguese', id: 4950 },
    rus: { name: 'Russian', id: 5222 },
    spa: { name: 'Spanish', id: 5540 },
    swh: { name: 'Swahili', id: 5665 },
    tam: { name: 'Tamil', id: 5725 },
    tel: { name: 'Telugu', id: 5816 },
    tur: { name: 'Turkish', id: 6134 },
    urd: { name: 'Urdu', id: 6287 },
    vie: { name: 'Vietnamese', id: 6356 },
} as const;

export type Accent = keyof typeof ACCENTS;

export const DEFAULT_ACCENT: Accent = 'eng';

export const isAccent = (code: string): code is Accent =>
    Object.hasOwn(ACCENTS, code);
