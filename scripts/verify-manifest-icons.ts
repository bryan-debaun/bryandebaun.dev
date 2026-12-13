#!/usr/bin/env node
/**
 * Checks the web manifest (src/app/manifest.ts) against the files on disk:
 * every icon it lists must exist under public/, and it must offer both an
 * "any" and a "maskable" icon at 512px plus a 192px icon, which is what
 * install prompts on Chrome and Android look for. The icons themselves come
 * from `pnpm icons:generate` (#69).
 */
import fs from 'node:fs';
import path from 'node:path';
import manifest from '../src/app/manifest';

const icons = manifest().icons ?? [];
const problems: string[] = [];

for (const icon of icons) {
    const file = path.join(process.cwd(), 'public', icon.src.replace(/^\//, ''));
    if (!fs.existsSync(file)) problems.push(`missing file: ${icon.src}`);
}

const has = (size: string, purpose: string) =>
    icons.some(
        (i) => i.sizes === size && (i.purpose ?? 'any').split(' ').includes(purpose),
    );

if (!has('192x192', 'any')) problems.push('no 192x192 "any" icon');
if (!has('512x512', 'any')) problems.push('no 512x512 "any" icon');
if (!has('512x512', 'maskable')) problems.push('no 512x512 "maskable" icon');

if (problems.length) {
    console.error('Web manifest icon problems:');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
}

console.log(`All ${icons.length} manifest icons exist.`);
