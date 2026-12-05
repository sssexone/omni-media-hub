import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const distDir = join(root, 'dist');
const releaseDir = join(root, 'release');

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
mkdirSync(releaseDir, { recursive: true });

function findEsbuildBin() {
  const pnpmDir = resolve(root, '../../node_modules/.pnpm');
  if (existsSync(pnpmDir)) {
    const entry = readdirSync(pnpmDir).find((name) => name.startsWith('esbuild@'));
    if (entry) {
      const bin = join(pnpmDir, entry, 'node_modules/esbuild/bin/esbuild');
      if (existsSync(bin)) return bin;
    }
  }
  return 'esbuild';
}

const esbuildBin = findEsbuildBin();

const entries = [
  { in: 'src/background.ts', out: 'dist/background.js', format: 'esm' },
  { in: 'src/content-bridge.ts', out: 'dist/content-bridge.js', format: 'iife' },
  { in: 'src/popup.ts', out: 'dist/popup.js', format: 'iife' },
];

for (const entry of entries) {
  execFileSync(
    esbuildBin,
    [
      join(root, entry.in),
      '--bundle',
      '--platform=browser',
      '--target=chrome114',
      `--format=${entry.format}`,
      `--outfile=${join(root, entry.out)}`,
    ],
    { stdio: 'inherit' },
  );
}

copyFileSync(join(root, 'manifest.json'), join(distDir, 'manifest.json'));
copyFileSync(join(root, 'popup.html'), join(distDir, 'popup.html'));

const zipPath = join(releaseDir, 'omni-extension.zip');
rmSync(zipPath, { force: true });
execFileSync('zip', ['-r', '-q', zipPath, '.'], { cwd: distDir, stdio: 'inherit' });

console.log('Extension built and packaged:', zipPath);
