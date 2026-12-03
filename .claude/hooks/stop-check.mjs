// Stop: before Claude finishes a turn, check every stack whose files changed:
//   JS/TS (package.json): the `typecheck` and `test:fast`/`test` scripts.
//   Rust (Cargo.toml in the root or in src-tauri/): cargo clippy -D warnings, then cargo test.
// A failing check = exit 2, so Claude keeps working and fixes it. Running out of time or a missing tool only warns:
// a cold first build must not look like a real error.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readInput, block, projectDir } from './lib.mjs';

const input = readInput();
if (input.stop_hook_active) process.exit(0); // avoid endless loops

const root = projectDir();
// Total time for all steps; keep it below the hook timeout in settings.json. CARGO overrides the cargo binary.
const deadline = Date.now() + (Number(process.env.STOP_CHECK_BUDGET_MS) || 270000);
const cargo = process.env.CARGO || 'cargo';

// -uall lists files inside new untracked directories (otherwise only "?? apps/").
const status = spawnSync('git status --porcelain -uall', { cwd: root, shell: true, encoding: 'utf8' });
const changedFiles = (status.stdout || '').split(/\r?\n/).map((l) => l.trim());
const changed = (re) => changedFiles.some((l) => re.test(l));

// Skip when the working tree is exactly as it was at the last fully green run (e.g. a turn that only answered a
// question). The fingerprint is the diff against HEAD plus the contents of untracked files; kept inside .git/.
const gitDir = spawnSync('git rev-parse --absolute-git-dir', { cwd: root, shell: true, encoding: 'utf8' }).stdout?.trim();
const okFile = gitDir && path.join(gitDir, 'claude-stop-check-ok');
const hash = crypto.createHash('sha256');
hash.update(spawnSync('git', ['diff', 'HEAD', '--binary'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 }).stdout || '');
for (const l of changedFiles.filter((l) => l.startsWith('??'))) {
  const f = l.slice(3).replace(/^"|"$/g, '');
  hash.update(f);
  try {
    hash.update(fs.readFileSync(path.join(root, f)));
  } catch {
    // unreadable or vanished: name only
  }
}
const fingerprint = hash.digest('hex');
if (okFile && fs.existsSync(okFile) && fs.readFileSync(okFile, 'utf8') === fingerprint) process.exit(0);

const steps = []; // { label, cwd, cmd, args } (args: run without a shell) or { label, cwd, cmd } (shell command line)
try {
  const scripts = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts || {};
  if (changed(/\.(ts|tsx|js|jsx|mjs|prisma)$/)) {
    const LOCKFILES = { 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lock': 'bun', 'bun.lockb': 'bun' };
    const pm = Object.entries(LOCKFILES).find(([f]) => fs.existsSync(path.join(root, f)))?.[1] ?? 'npm';
    for (const name of [scripts.typecheck && 'typecheck', scripts['test:fast'] ? 'test:fast' : scripts.test && 'test'].filter(Boolean))
      steps.push({ label: `${pm} run ${name}`, cwd: root, cmd: `${pm} run ${name}` });
  }
} catch {
  // no package.json yet
}
const cargoDir = [root, path.join(root, 'src-tauri')].find((d) => fs.existsSync(path.join(d, 'Cargo.toml')));
if (cargoDir && changed(/\.rs$|Cargo\.(toml|lock)$/)) {
  steps.push({ label: 'cargo clippy', cwd: cargoDir, cmd: cargo, args: ['clippy', '--workspace', '--all-targets', '--', '-D', 'warnings'] });
  steps.push({ label: 'cargo test', cwd: cargoDir, cmd: cargo, args: ['test', '--workspace'] });
}

const warnings = [];
for (const s of steps) {
  const left = deadline - Date.now();
  if (left <= 0) {
    warnings.push(`${s.label} skipped (time budget used up)`);
    continue;
  }
  const opts = { cwd: s.cwd, encoding: 'utf8', timeout: left, env: { ...process.env, CARGO_TERM_COLOR: 'never' } };
  const r = s.args ? spawnSync(s.cmd, s.args, opts) : spawnSync(s.cmd, { ...opts, shell: true });
  if (r.error?.code === 'ETIMEDOUT') {
    warnings.push(`${s.label} timed out, not checked (a cold build is slow: run it once by hand)`);
  } else if (r.error?.code === 'ENOENT') {
    warnings.push(`${s.label} not run: "${s.cmd}" is not installed or not on PATH`);
  } else if (r.status !== 0) {
    const out = `${r.stdout || ''}\n${r.stderr || ''}`.trim();
    block(`"${s.label}" failed. Fix it before finishing:\n${out.slice(-3000)}`);
  }
}
// Only a run where every step really passed is remembered (a timeout or missing tool = not checked).
if (okFile && !warnings.length) fs.writeFileSync(okFile, fingerprint);
if (warnings.length) process.stdout.write(JSON.stringify({ systemMessage: `Stop check: ${warnings.join('; ')}` }) + '\n');
