#!/usr/bin/env node
// One-time setup after cloning: pick a Claude Code preset, set the project name, then remove itself.
// Usage: node init.mjs [lite|hard]
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PRESETS = {
  lite: 'small projects (portfolio, landing): coder + reviewer, short PLAN.md, commits on main allowed',
  hard: 'full flow: SPEC.md, stages, planner → coder → qa → reviewer, develop branch, task ids in commits',
};

const rl = readline.createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator](); // buffers lines, so piped answers work too
const ask = async (q, def) => {
  process.stdout.write(`${q}${def ? ` [${def}]` : ''}: `);
  return ((await lines.next()).value ?? '').trim() || def;
};

let preset = process.argv[2];
if (!PRESETS[preset]) {
  console.log('Claude Code presets:');
  Object.entries(PRESETS).forEach(([name, desc], i) => console.log(`  ${i + 1}) ${name} – ${desc}`));
  const a = (await ask('Choose preset', 'lite')).toLowerCase();
  preset = PRESETS[a] ? a : Object.keys(PRESETS)[Number(a) - 1];
  if (!preset) {
    console.error(`Unknown preset "${a}".`);
    process.exit(1);
  }
}
const name = await ask('Project name', path.basename(root));
const freshGit = /^y/i.test(await ask("Start a fresh git history (drops the template's .git)?", 'y'));
const startSpec = /^y/i.test(await ask('Start Claude now to describe the project and write the spec (/spec)?', 'y'));
rl.close();

// Apply the preset overlay: copy its files over the base (= hard), then delete what it lists in remove.txt.
const overlay = path.join(root, 'presets', preset);
if (fs.existsSync(overlay)) {
  const removeFile = path.join(overlay, 'remove.txt');
  const remove = fs.existsSync(removeFile) ? fs.readFileSync(removeFile, 'utf8').split(/\r?\n/).filter(Boolean) : [];
  fs.rmSync(removeFile);
  for (const p of remove) fs.rmSync(path.join(root, p), { recursive: true, force: true });
  fs.cpSync(overlay, root, { recursive: true });
}
fs.rmSync(path.join(root, 'presets'), { recursive: true, force: true });

// Fill {{PROJECT_NAME}} everywhere outside .git.
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== '.git' && e.name !== 'node_modules') walk(p);
    } else if (/\.(md|json|mjs)$/.test(e.name)) {
      const text = fs.readFileSync(p, 'utf8');
      if (text.includes('{{PROJECT_NAME}}')) fs.writeFileSync(p, text.replaceAll('{{PROJECT_NAME}}', name));
    }
  }
}
walk(root);

fs.writeFileSync(path.join(root, 'README.md'), `# ${name}\n`);
fs.rmSync(path.join(root, 'test.mjs'), { force: true }); // template self-test, not needed in projects
fs.rmSync(fileURLToPath(import.meta.url));

if (freshGit) {
  fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
  execSync('git init -q -b main', { cwd: root, stdio: 'inherit' });
}
// First commit on main, so branches can be cut from it; hard works on develop (Claude may not commit on main/develop).
const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
git(['add', '-A']);
const commit = git(['commit', '-q', '-m', `chore: set up Claude Code (${preset} preset)`]);
if (commit.status !== 0) {
  console.log(`\nInitial commit failed – commit manually:\n${(commit.stderr || commit.stdout).trim()}`);
} else if (preset === 'hard') {
  git(['switch', '-q', '-c', 'develop']);
}

console.log(`\nDone: "${name}" set up with the ${preset} preset.`);
const doc = preset === 'lite' ? 'docs/PLAN.md' : 'docs/SPEC.md';
if (startSpec) {
  // The interview needs the terminal, so Claude gets our stdio.
  const r = spawnSync('claude', ['/spec'], { cwd: root, stdio: 'inherit', shell: true });
  if (r.status === 0) process.exit(0);
  console.log('\nClaude Code exited with an error or is not installed (`npm i -g @anthropic-ai/claude-code`).');
}
console.log(`Next: run \`claude\` here and type /spec – it interviews you and writes ${doc} and CLAUDE.md.`);
