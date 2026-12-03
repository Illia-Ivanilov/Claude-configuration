// PostToolUse(Edit|Write): format with Prettier and fix/report ESLint errors; Rust files with rustfmt.
// Does nothing until the tools are installed (early stage 0).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { readInput, block, projectDir } from './lib.mjs';

const { tool_input = {} } = readInput();
const file = tool_input.file_path;
if (!file || !fs.existsSync(file)) process.exit(0);

const norm = file.replace(/\\/g, '/');
if (/\/(node_modules|dist|build|\.next|coverage|generated|target)\//.test(norm)) process.exit(0);
if (/pnpm-lock\.yaml$|package-lock\.json$/.test(norm)) process.exit(0);

const ext = path.extname(file).toLowerCase();
const formatExt = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.css', '.md', '.yml', '.yaml', '.rs'];
const lintExt = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
if (!formatExt.includes(ext)) process.exit(0);

const root = projectDir();
const win = process.platform === 'win32';
const bin = (name) => {
  const p = path.join(root, 'node_modules', '.bin', name + (win ? '.cmd' : ''));
  return fs.existsSync(p) ? p : null;
};
const run = (exe, args) =>
  spawnSync(`"${exe}" ${args.map((a) => `"${a}"`).join(' ')}`, { cwd: root, shell: true, encoding: 'utf8', timeout: 50000 });

// rustfmt from PATH (not node_modules). `rustfmt <file>` defaults to edition 2015 unless rustfmt.toml says otherwise,
// so fall back to the edition of the nearest Cargo.toml; a syntax error blocks like it does for Prettier.
function formatRust() {
  const rustfmt = spawnSync('rustfmt', ['--version'], { encoding: 'utf8' });
  if (rustfmt.status !== 0) process.exit(0); // toolchain not installed yet
  const args = [];
  for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
    const cargo = path.join(dir, 'Cargo.toml');
    const edition = fs.existsSync(cargo) && /^\s*edition\s*=\s*"(\d{4})"/m.exec(fs.readFileSync(cargo, 'utf8'));
    if (edition) {
      args.push('--edition', edition[1]);
      break;
    }
    if (dir === path.dirname(dir) || dir === root) break;
  }
  // No shell: the file name is never parsed by one (rustfmt is a plain .exe, no .cmd shim).
  const r = spawnSync('rustfmt', [...args, file], { cwd: root, encoding: 'utf8', timeout: 50000 });
  if (r.status !== 0) block(`rustfmt failed on ${file} (syntax error?):\n${(r.stderr || r.stdout || '').slice(0, 1500)}`);
  process.exit(0);
}

if (ext === '.rs') formatRust();

const prettier = bin('prettier');
if (prettier) {
  const r = run(prettier, ['--write', file]);
  if (r.status !== 0) block(`Prettier failed on ${file} (syntax error?):\n${(r.stderr || r.stdout || '').slice(0, 1500)}`);
}

const eslint = lintExt.includes(ext) ? bin('eslint') : null;
if (eslint) {
  const r = run(eslint, ['--fix', '--cache', '--cache-location', 'node_modules/.cache/eslint/', file]);
  if (r.status === 1) block(`ESLint errors in ${file}, please fix:\n${(r.stdout || r.stderr || '').slice(0, 2500)}`);
}
