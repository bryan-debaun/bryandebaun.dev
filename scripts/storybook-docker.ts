/**
 * Runs the component visual tests (#62) inside the Playwright Docker image,
 * the same image CI uses, so screenshots match the committed baselines.
 * Rendering differs between operating systems, so a baseline made on Windows
 * or macOS would never match CI.
 *
 *   pnpm storybook:docker           # check against the baselines
 *   pnpm storybook:docker --update  # rewrite them (review the diff!)
 *
 * The repo is mounted at /work; its node_modules is masked by a volume of its
 * own, so the Linux install never touches the host's.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const playwright = JSON.parse(
    fs.readFileSync(
        path.join(root, 'node_modules', '@playwright', 'test', 'package.json'),
        'utf8',
    ),
).version as string;
const pnpm = String(pkg.packageManager).replace(/^pnpm@/, '').split('+')[0];
const update = process.argv.includes('--update');

const inner = [
    `npm install -g pnpm@${pnpm} --silent`,
    // The store outside /work: by default pnpm puts it next to the project.
    'pnpm install --frozen-lockfile --store-dir /root/.pnpm-store',
    'pnpm storybook:build',
    `pnpm exec playwright test -c playwright.storybook.config.ts${update ? ' --update-snapshots' : ''}`,
].join(' && ');

const image = `mcr.microsoft.com/playwright:v${playwright}-noble`;
console.log(`Running in ${image}${update ? ' (updating baselines)' : ''}`);

const result = spawnSync(
    'docker',
    [
        'run',
        '--rm',
        '--ipc=host',
        '-e',
        'CI=true',
        '-v',
        `${root}:/work`,
        '-v',
        '/work/node_modules',
        '-w',
        '/work',
        image,
        'bash',
        '-c',
        inner,
    ],
    { stdio: 'inherit' },
);
process.exit(result.status ?? 1);
