/** Text files are bundled as strings (`turbopack.rules` in next.config.ts). */
declare module '*.txt' {
    const text: string;
    export default text;
}
