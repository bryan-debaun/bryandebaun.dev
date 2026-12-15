import fs from 'node:fs';
import path from 'node:path';
import type { Note } from './convert';

/** Every note in the vault, skipping Obsidian's own folders. */
export function readVault(vault: string): Note[] {
    const notes: Note[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue; // .obsidian, .trash, .git
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (entry.name.toLowerCase().endsWith('.md')) {
                notes.push({
                    path: path.relative(vault, full).split(path.sep).join('/'),
                    content: fs.readFileSync(full, 'utf8'),
                });
            }
        }
    };
    walk(vault);
    return notes;
}
