// Stop: before Claude finishes a turn, run typecheck and fast tests if code changed.
// Failure = exit 2, so Claude keeps working and fixes it.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readInput, block, projectDir } from './lib.mjs';

const input = readInput();
if (input.stop_hook_active) process.exit(0); // avoid endless loops

const root = projectDir();
let scripts;
try {
  scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {};
} catch {
  process.exit(0); // no package.json yet
}

// -uall lists files inside new untracked directories (otherwise only "?? apps/").
const status = spawnSync('git status --porcelain -uall', { cwd: root, shell: true, encoding: 'utf8' });
const changed = (status.stdout || '').split(/\r?\n/).filter((l) => /\.(ts|tsx|js|jsx|mjs|prisma)$/.test(l.trim()));
if (changed.length === 0) process.exit(0);

const LOCKFILES = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' };
const pm = Object.entries(LOCKFILES).find(([f]) => fs.existsSync(path.join(root, f)))?.[1] ?? 'npm';

const steps = [scripts.typecheck && 'typecheck', scripts['test:fast'] ? 'test:fast' : scripts.test && 'test'].filter(Boolean);
for (const name of steps) {
  const r = spawnSync(`${pm} run ${name}`, { cwd: root, shell: true, encoding: 'utf8', timeout: 240000 });
  if (r.status !== 0) {
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
    block(`"${pm} run ${name}" failed. Fix it before finishing:\n${out.slice(-3000)}`);
  }
}
