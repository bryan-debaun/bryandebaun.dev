import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LumisonaWriter from '../LumisonaWriter';

const fetchMock = vi.fn();

const answer = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status });

function show() {
    render(
        <QueryClientProvider
            client={
                new QueryClient({
                    defaultOptions: { queries: { retryDelay: 0 } },
                })
            }
        >
            <LumisonaWriter
                first={{
                    text: 'river',
                    translation: {
                        words: [
                            { word: 'river', ipa: 'ri3fœr', guessed: false },
                        ],
                        skipped: [],
                    },
                }}
                typeClassName="font"
            />
        </QueryClientProvider>,
    );
}

const type = (value: string) =>
    fireEvent.change(screen.getByLabelText('Write something in English'), {
        target: { value },
    });

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
});

describe('LumisonaWriter', () => {
    it('opens with the first word drawn, without asking the server', () => {
        show();
        expect(screen.getByRole('img', { name: 'Rīför' })).toBeInTheDocument();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('draws what is typed, and says what was guessed or left out', async () => {
        fetchMock.mockResolvedValue(
            answer({
                words: [{ word: 'zorblax', ipa: 'zɒ3rblɒkʼs', guessed: true }],
                skipped: ['42'],
            }),
        );
        show();
        type('zorblax 42');
        expect(
            await screen.findByRole('img', { name: 'Zå̄rblåks' }),
        ).toBeInTheDocument();
        expect(
            screen.getByText(/guessed from the letters: zorblax\./),
        ).toBeInTheDocument();
        expect(screen.getByText(/Left out.*: 42\./)).toBeInTheDocument();
        expect(fetchMock.mock.calls[0][0]).toBe(
            '/api/lumisona?text=zorblax+42',
        );
    });

    it('says so when the translation fails', async () => {
        fetchMock.mockImplementation(async () => answer({}, 500));
        show();
        type('hello');
        expect(
            await screen.findByText(/couldn't be translated/),
        ).toBeInTheDocument();
        expect(screen.queryByRole('img')).not.toBeInTheDocument();
    });

    it('clears the drawing and the buttons when the text is cleared', () => {
        show();
        type('');
        expect(screen.queryByRole('img')).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Copy spelling' }),
        ).toBeDisabled();
    });

    it('turns tones and color off', async () => {
        const user = userEvent.setup();
        show();
        await user.click(screen.getByLabelText('Tones'));
        const word = screen.getByRole('img', { name: 'Riför' });
        expect(word.innerHTML).toContain('linearGradient');

        await user.click(screen.getByLabelText('Color'));
        expect(word.innerHTML).not.toContain('linearGradient');
        expect(screen.queryByLabelText('Glow')).not.toBeInTheDocument();
    });

    it('copies the spelling', async () => {
        const user = userEvent.setup();
        show();
        await user.click(screen.getByRole('button', { name: 'Copy spelling' }));
        expect(await navigator.clipboard.readText()).toBe('Rīför');
        expect(screen.getByRole('status')).toHaveTextContent(
            'Spelling copied.',
        );
    });

    describe('listening', () => {
        const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
        const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
        const button = (name: string) => screen.getByRole('button', { name });
        const player = () => play.mock.contexts[0] as HTMLAudioElement;
        beforeEach(() => {
            play.mockReset().mockResolvedValue(undefined);
            pause.mockReset().mockReturnValue(undefined);
        });

        it('plays the words as they are drawn, and stops', async () => {
            const user = userEvent.setup();
            show();
            await user.click(screen.getByLabelText('Tones'));
            await user.click(button('Listen'));
            expect(player().src).toContain(
                '/api/lumisona/speech?text=river&tones=0&accent=eng',
            );

            await user.click(button('Stop'));
            expect(pause).toHaveBeenCalled();
            expect(button('Listen')).toBeEnabled();
        });

        it('plays again in a new accent, but only while playing', async () => {
            const user = userEvent.setup();
            show();
            const accent = screen.getByLabelText('Accent');
            expect(accent).toHaveDisplayValue('English');
            await user.selectOptions(accent, 'Hindi');
            expect(play).not.toHaveBeenCalled();

            await user.click(button('Listen'));
            expect(player().src).toContain('accent=hin');
            await user.selectOptions(accent, 'Turkish');
            expect(play).toHaveBeenCalledTimes(2);
            expect(player().src).toContain('accent=tur');
        });

        it('says it is getting ready until the audio starts', async () => {
            const user = userEvent.setup();
            show();
            await user.click(button('Listen'));
            const status = screen.getByRole('status');
            expect(status).toHaveTextContent('Getting the audio ready');
            fireEvent.playing(player());
            expect(status).toBeEmptyDOMElement();
        });

        it('is ready again when the audio ends', async () => {
            const user = userEvent.setup();
            show();
            await user.click(button('Listen'));
            fireEvent.ended(player());
            expect(button('Listen')).toBeEnabled();
        });

        it('says so when the audio fails', async () => {
            const user = userEvent.setup();
            play.mockRejectedValue(new DOMException('', 'NotSupportedError'));
            show();
            await user.click(button('Listen'));
            expect(
                await screen.findByText(/couldn't be played/),
            ).toBeInTheDocument();
            expect(button('Listen')).toBeEnabled();
        });
    });
});
