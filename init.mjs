#!/usr/bin/env node
// One-time setup after cloning: pick a Claude Code preset, set the project name, then remove itself.
// Usage: node init.mjs [lite|hard]
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execSync } from 'node:child_process';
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
fs.rmSync(fileURLToPath(import.meta.url));

if (freshGit) {
  fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
  execSync('git init -q -b main', { cwd: root, stdio: 'inherit' });
}

console.log(`\nDone: "${name}" set up with the ${preset} preset.`);
console.log('Next: fill the remaining {{…}} placeholders in CLAUDE.md' + (preset === 'lite' ? ' and docs/PLAN.md.' : ' and replace docs/SPEC.md with your spec.'));
