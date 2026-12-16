/** The parts of the Emscripten module that src/lib/lumisona/speak.ts uses. */
export interface VoiceEngine {
    ccall(
        name: 'voice_open' | 'voice_speak' | 'voice_samples',
        returns: 'number',
        argTypes: ('number' | 'string')[],
        args: (number | string)[],
    ): number;
    HEAP16: Int16Array;
}
export default function createEngine(): Promise<VoiceEngine>;
