#!/usr/bin/env node
/**
 * Downloads the Lumisona voice into voice/model/, unless it's already there.
 * It's 190 MB, so it's kept in a GitHub release and not in the repo.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

const RELEASE = 'https://github.com/bryan-debaun/bryandebaun.dev/releases/download/lumisona-voice-1';
const VOICE = path.join(__dirname, '..', 'voice');
const ATTEMPTS = 3;

async function download(name: string, sha256: string): Promise<Buffer> {
    for (let attempt = 1; ; attempt++) {
        try {
            const res = await fetch(`${RELEASE}/${name}`);
            if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
            const data = Buffer.from(await res.arrayBuffer());
            if (createHash('sha256').update(data).digest('hex') !== sha256) {
                throw new Error(`${name} isn't the file voice/model.json lists`);
            }
            return data;
        } catch (error) {
            if (attempt === ATTEMPTS) throw error;
            await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
        }
    }
}

async function main(): Promise<void> {
    const files: Record<string, { bytes: number; sha256: string }> = JSON.parse(
        await readFile(path.join(VOICE, 'model.json'), 'utf8'),
    );
    const folder = path.join(VOICE, 'model');
    await mkdir(folder, { recursive: true });
    await Promise.all(
        Object.entries(files).map(async ([name, { bytes, sha256 }]) => {
            const file = path.join(folder, name);
            const size = await stat(file).then((s) => s.size, () => 0);
            if (size === bytes) return;
            await writeFile(`${file}.part`, await download(name, sha256));
            await rename(`${file}.part`, file);
            console.log(`Downloaded the voice's ${name}`);
        }),
    );
}

main().catch((error) => {
    console.error("The Lumisona voice couldn't be downloaded:", error);
    process.exit(1);
});
