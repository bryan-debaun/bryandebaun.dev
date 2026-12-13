import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';

describe('Ratings page static checks', () => {
    it('reads books through the catalog read path for embedded ratings', () => {
        const filePath = path.resolve(
            process.cwd(),
            'src',
            'app',
            'ratings',
            'page.tsx',
        );
        const src = readFileSync(filePath, 'utf8');
        // Server-side read, not a fetch to this app's own proxy route (#163)
        expect(src).toContain("from '@/lib/catalog/server'");
        expect(src).not.toContain('/api/mcp/');
    });
});
