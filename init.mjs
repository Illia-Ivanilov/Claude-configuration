#!/usr/bin/env node
// Claude Code setup from this template.
//   node init.mjs [preset]                 turn this clone into a new project (removes itself afterwards)
//   node init.mjs [preset] --into <dir>    install into, or update, an existing repo (this template stays untouched)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PRESETS = {
  lite: 'small projects (portfolio, landing): coder + reviewer, short PLAN.md, commits on main allowed',
  medium: 'spec-driven, solo/small team: SPEC.md, planner → coder → reviewer, feature branches into main, no task ids',
  hard: 'full flow: SPEC.md, stages, planner → coder → qa → reviewer, develop branch, task ids in commits',
};
// Project-type profiles live in profiles/<name>.json (see applyProfile); web is the template's own default.
const PROFILES = Object.fromEntries(
  fs.readdirSync(path.join(root, 'profiles')).filter((f) => f.endsWith('.json'))
    .map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(root, 'profiles', f), 'utf8')).description]),
);
const TEMPLATE_ONLY = ['presets', 'profiles', 'init.mjs', 'test.mjs', 'README.md', 'README.ru.md', 'README.uk.md', 'LICENSE', 'CHANGELOG.md', 'assets', '.github/workflows/template-test.yml'];
// Belong to the project after the first install: never overwritten (.gitignore/.mcp.json get missing entries merged in).
// Includes the config files a profile adds (Rust toolchain/format settings, CI): the project tunes them.
const OWNED = /^(CLAUDE\.md|docs\/.*|\.gitignore|\.gitattributes|\.mcp\.json|rust-toolchain\.toml|rustfmt\.toml|\.cargo\/.*|\.github\/.*)$/;
// Template-managed files that an update may delete when the template/preset no longer has them.
const MANAGED = /^\.claude\/(agents|skills|hooks)\//;

const args = process.argv.slice(2);
const intoAt = args.indexOf('--into');
if (intoAt >= 0 && !args[intoAt + 1]) fail('Usage: node init.mjs [preset] --into <dir>');
const into = intoAt >= 0 ? path.resolve(args[intoAt + 1]) : null;
const presetArg = args.find((a, i) => !a.startsWith('--') && (intoAt < 0 || i !== intoAt + 1));
const profileArg = args.find((a) => a.startsWith('--profile='))?.slice(10);
const attributionArg = args.find((a) => a.startsWith('--attribution='))?.slice(14);
if (attributionArg && !/^(on|off)$/.test(attributionArg)) fail('Usage: --attribution=on|off');

function fail(msg) {
  console.error(msg);
  process.exit(1);
}
const sh = (cmd, cwd) => {
  try {
    return execSync(cmd, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const yes = (a) => /^y/i.test(a);

// Relative posix paths of all files under dir (skips .git and node_modules).
function files(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === '.git' || e.name === 'node_modules') return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p, base) : [path.relative(base, p).replace(/\\/g, '/')];
  });
}

const rl = readline.createInterface({ input: process.stdin });
const lines = rl[Symbol.asyncIterator](); // buffers lines, so piped answers work too
const ask = async (q, def) => {
  process.stdout.write(`${q}${def ? ` [${def}]` : ''}: `);
  return ((await lines.next()).value ?? '').trim() || def;
};

async function choosePreset(def) {
  if (PRESETS[presetArg]) return presetArg;
  console.log('Claude Code presets:');
  Object.entries(PRESETS).forEach(([n, desc], i) => console.log(`  ${i + 1}) ${n} – ${desc}`));
  const a = (await ask('Choose preset', def)).toLowerCase();
  return PRESETS[a] ? a : Object.keys(PRESETS)[Number(a) - 1] || fail(`Unknown preset "${a}".`);
}

async function chooseProfile(def) {
  if (profileArg) return PROFILES[profileArg] ? profileArg : fail(`Unknown profile "${profileArg}" (${Object.keys(PROFILES).join(', ')}).`);
  console.log('Project types (profiles):');
  Object.entries(PROFILES).forEach(([n, desc], i) => console.log(`  ${i + 1}) ${n} – ${desc}`));
  const a = (await ask('Choose profile', def)).toLowerCase();
  return PROFILES[a] ? a : Object.keys(PROFILES)[Number(a) - 1] || fail(`Unknown profile "${a}".`);
}

// AI attribution in commits and PRs: off (default) hides Claude Code's Co-Authored-By trailer and PR footer, and
// guard-git blocks them; on keeps Claude Code's defaults.
async function chooseAttribution(def) {
  if (attributionArg) return attributionArg === 'on';
  return yes(await ask('Allow AI attribution in commits and PRs (Co-Authored-By: Claude, "Generated with Claude Code")?', def ? 'y' : 'n'));
}
const ATTRIBUTION_OFF_LINE = '- Commits and PR descriptions carry no AI attribution: no `Co-Authored-By: Claude`, no "Generated with Claude Code" lines. The author is the human git user.';
const ATTRIBUTION_ON_LINE = '- Commits and PR descriptions keep the AI attribution of Claude Code (the `Co-Authored-By` trailer and the "Generated with Claude Code" line); do not remove it.';

function applyAttribution(dir) {
  const sp = path.join(dir, '.claude/settings.json');
  const s = JSON.parse(fs.readFileSync(sp, 'utf8'));
  delete s.attribution; // Claude Code's defaults add the trailer and the PR line
  fs.writeFileSync(sp, JSON.stringify(s, null, 4) + '\n');
  const rp = path.join(dir, '.claude/hooks/git-rules.json');
  const rules = fs.existsSync(rp) ? JSON.parse(fs.readFileSync(rp, 'utf8')) : {};
  fs.writeFileSync(rp, JSON.stringify({ ...rules, aiAttribution: true }) + '\n');
  const cp = path.join(dir, 'CLAUDE.md');
  if (fs.existsSync(cp)) fs.writeFileSync(cp, fs.readFileSync(cp, 'utf8').replace(ATTRIBUTION_OFF_LINE, ATTRIBUTION_ON_LINE));
}

// A profile removes what does not fit the project type (the template itself is the `web` profile) and may add
// plugins, allow rules, .gitignore lines and files: everything under profiles/<name>/ is copied over the template.
function applyProfile(dir, profile) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, 'profiles', `${profile}.json`), 'utf8'));
  const overlay = path.join(dir, 'profiles', profile);
  if (fs.existsSync(overlay)) fs.cpSync(overlay, dir, { recursive: true });
  const sp = path.join(dir, '.claude/settings.json');
  const s = JSON.parse(fs.readFileSync(sp, 'utf8'));
  for (const k of p.removePlugins || []) delete s.enabledPlugins?.[k];
  for (const k of p.removeMarketplaces || []) delete s.extraKnownMarketplaces?.[k];
  s.enabledPlugins = { ...s.enabledPlugins, ...p.addPlugins };
  s.extraKnownMarketplaces = { ...s.extraKnownMarketplaces, ...p.addMarketplaces };
  if (s.permissions?.allow) {
    s.permissions.allow = s.permissions.allow.filter((a) => !(p.removeAllow || []).some((x) => a.includes(x)));
    s.permissions.allow.push(...(p.addAllow || []).filter((a) => !s.permissions.allow.includes(a)));
  }
  fs.writeFileSync(sp, JSON.stringify(s, null, 4) + '\n');
  if (p.gitignoreAdd?.length) fs.appendFileSync(path.join(dir, '.gitignore'), `\n# ${profile} profile\n${p.gitignoreAdd.join('\n')}\n`);
  const lineRes = (p.removeLines || []).map((r) => new RegExp(r));
  for (const f of files(dir).filter((f) => /^(CLAUDE\.md|\.claude\/.*\.md|docs\/guidelines\/.*\.md)$/.test(f))) {
    const fp = path.join(dir, f);
    let text = fs.readFileSync(fp, 'utf8');
    for (const t of p.removeText || []) text = text.replaceAll(t, '');
    for (const [from, to] of p.replace || []) text = text.replaceAll(from, to);
    text = text.split('\n').filter((l) => !lineRes.some((re) => re.test(l))).join('\n');
    fs.writeFileSync(fp, text);
  }
}

// Turns `dir` (a copy of this template) into the final file set of `preset` + `profile`.
function build(dir, preset, profile, name, version, aiAttribution) {
  const overlay = path.join(dir, 'presets', preset);
  if (fs.existsSync(overlay)) {
    const removeFile = path.join(overlay, 'remove.txt');
    const remove = fs.existsSync(removeFile) ? fs.readFileSync(removeFile, 'utf8').split(/\r?\n/).filter(Boolean) : [];
    fs.rmSync(removeFile, { force: true });
    for (const p of remove) fs.rmSync(path.join(dir, p), { recursive: true, force: true });
    fs.cpSync(overlay, dir, { recursive: true });
  }
  applyProfile(dir, profile);
  if (aiAttribution) applyAttribution(dir);
  for (const p of TEMPLATE_ONLY) fs.rmSync(path.join(dir, p), { recursive: true, force: true });
  for (const d of ['.github/workflows', '.github']) { // left empty when the profile brings no CI (generic)
    const p = path.join(dir, d);
    if (fs.existsSync(p) && !fs.readdirSync(p).length) fs.rmdirSync(p);
  }
  for (const f of files(dir).filter((f) => /\.(md|json|mjs)$/.test(f))) {
    const p = path.join(dir, f);
    const text = fs.readFileSync(p, 'utf8');
    if (text.includes('{{PROJECT_NAME}}')) fs.writeFileSync(p, text.replaceAll('{{PROJECT_NAME}}', name));
  }
  fs.writeFileSync(path.join(dir, '.claude/template.json'), JSON.stringify({ preset, profile, aiAttribution, version }, null, 2) + '\n');
}

function offerSpec(dir, doc) {
  // The interview needs the terminal, so Claude gets our stdio.
  const r = spawnSync('claude', ['/spec'], { cwd: dir, stdio: 'inherit', shell: true });
  if (r.status === 0) process.exit(0);
  console.log('\nClaude Code exited with an error or is not installed (`npm i -g @anthropic-ai/claude-code`).');
  console.log(`Next: run \`claude\` in ${dir} and type /spec – it interviews you and writes ${doc} and CLAUDE.md.`);
}

// Release tag (v1.2.0), or tag + commits since it (v1.2.0-3-gabc1234), or the bare hash when there is no tag yet.
const version = sh('git describe --tags --always', root) || 'unknown';
const specDoc = (preset) => (preset === 'lite' ? 'docs/PLAN.md' : 'docs/SPEC.md');

if (!into) {
  // ---- New project from this clone (or from GitHub "Use this template") ----
  const preset = await choosePreset('lite');
  const profile = await chooseProfile('web');
  const aiAttribution = await chooseAttribution(false);
  const name = await ask('Project name', path.basename(root));
  // A plain clone still points at the template repo: start fresh. A repo made with "Use this template" is already yours.
  const fromTemplateRepo = /Claude-configuration(\.git)?$/i.test(sh('git remote get-url origin', root));
  const hasGit = fs.existsSync(path.join(root, '.git'));
  const freshGit = !hasGit || yes(await ask("Start a fresh git history (drops the template's .git)?", fromTemplateRepo ? 'y' : 'n'));
  const startSpec = yes(await ask('Start Claude now to describe the project and write the spec (/spec)?', 'y'));
  rl.close();

  build(root, preset, profile, name, version, aiAttribution);
  fs.writeFileSync(path.join(root, 'README.md'), `# ${name}\n`);

  if (freshGit) {
    fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
    execSync('git init -q -b main', { cwd: root, stdio: 'inherit' });
  }
  // First commit, so branches can be cut from it; hard works on develop (Claude may not commit on main/develop).
  const git = (a) => spawnSync('git', a, { cwd: root, encoding: 'utf8' });
  git(['add', '-A']);
  const commit = git(['commit', '-q', '-m', `chore: set up Claude Code (${preset} preset, ${profile} profile)`]);
  if (commit.status !== 0) console.log(`\nInitial commit failed – commit manually:\n${(commit.stderr || commit.stdout).trim()}`);
  else if (preset === 'hard') git(['switch', '-q', '-c', 'develop']);

  console.log(`\nDone: "${name}" set up with the ${preset} preset, ${profile} profile.`);
  if (startSpec) offerSpec(root, specDoc(preset));
  else console.log(`Next: run \`claude\` here and type /spec – it interviews you and writes ${specDoc(preset)} and CLAUDE.md.`);
  process.exit(0);
}

// ---- Install into / update an existing repo ----
if (!fs.statSync(into, { throwIfNoEntry: false })?.isDirectory()) fail(`Not a directory: ${into}`);
let installed = null;
try {
  installed = JSON.parse(fs.readFileSync(path.join(into, '.claude/template.json'), 'utf8'));
} catch {
  // first install
}
if (installed) {
  console.log(`Found ${installed.preset} preset (template ${installed.version}); this template is ${version}.`);
  if (installed.version !== version) console.log(`What changed: ${path.join(root, 'CHANGELOG.md')}`);
}
const preset = await choosePreset(installed?.preset || 'lite');
const profile = await chooseProfile(installed?.profile || 'web');
const aiAttribution = await chooseAttribution(installed?.aiAttribution ?? false);
const firstInstall = !fs.existsSync(path.join(into, 'CLAUDE.md'));
const name = firstInstall ? await ask('Project name', path.basename(into)) : path.basename(into);

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-config-'));
fs.cpSync(root, stage, { recursive: true, filter: (p) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(p.slice(root.length)) });
build(stage, preset, profile, name, version, aiAttribution);

// Files the template knows about in any preset: only these may be deleted from the target.
const known = new Set([...files(root), ...Object.keys(PRESETS).flatMap((p) => files(path.join(root, 'presets', p)))]);
const plan = []; // [mark, file, apply()]
for (const f of files(stage)) {
  const from = path.join(stage, f);
  const to = path.join(into, f);
  if (!fs.existsSync(to)) {
    plan.push(['+', f, () => fs.cpSync(from, to)]);
  } else if (f === '.gitignore') {
    const have = new Set(fs.readFileSync(to, 'utf8').split(/\r?\n/).map((l) => l.trim()));
    const missing = fs.readFileSync(from, 'utf8').split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#') && !have.has(l.trim()));
    if (missing.length) plan.push(['~', `${f} (add ${missing.join(' ')})`, () => fs.appendFileSync(to, `\n# Claude Code template\n${missing.join('\n')}\n`)]);
  } else if (f === '.mcp.json') {
    try {
      const mine = JSON.parse(fs.readFileSync(to, 'utf8'));
      const theirs = JSON.parse(fs.readFileSync(from, 'utf8')).mcpServers;
      const missing = Object.keys(theirs).filter((k) => !mine.mcpServers?.[k]);
      if (missing.length) {
        plan.push(['~', `${f} (add ${missing.join(', ')})`, () => {
          mine.mcpServers = { ...mine.mcpServers, ...Object.fromEntries(missing.map((k) => [k, theirs[k]])) };
          fs.writeFileSync(to, JSON.stringify(mine, null, 2) + '\n');
        }]);
      }
    } catch {
      console.log(`! ${f} is not valid JSON – left as is.`);
    }
  } else if (!OWNED.test(f) && !fs.readFileSync(from).equals(fs.readFileSync(to))) {
    plan.push(['~', f, () => fs.cpSync(from, to)]);
  }
}
const staged = new Set(files(stage));
for (const f of files(path.join(into, '.claude'), into)) {
  if (MANAGED.test(f) && known.has(f) && !staged.has(f)) plan.push(['-', f, () => fs.rmSync(path.join(into, f))]);
}

if (!plan.length) {
  console.log('Already up to date.');
  rl.close();
  fs.rmSync(stage, { recursive: true, force: true });
  process.exit(0);
}
console.log(`\n${firstInstall ? 'Install' : 'Update'} ${preset} preset, ${profile} profile into ${into}:  (+ add  ~ update  - remove; CLAUDE.md and docs/ are never overwritten)`);
for (const [mark, f] of plan) console.log(`  ${mark} ${f}`);
const apply = yes(await ask('Apply?', 'y'));
const startSpec = apply && firstInstall && yes(await ask('Start Claude now to describe the project and write the spec (/spec)?', 'y'));
rl.close();
if (!apply) process.exit(0);

for (const [, f, run] of plan) {
  fs.mkdirSync(path.dirname(path.join(into, f.split(' ')[0])), { recursive: true });
  run();
}
fs.rmSync(stage, { recursive: true, force: true });

console.log('\nDone. Review with `git diff` / `git status` and commit (nothing was committed).');
if (preset === 'hard' && !sh('git rev-parse --verify develop', into)) console.log('hard preset works on a `develop` branch: create it with `git switch -c develop`.');
if (startSpec) offerSpec(into, specDoc(preset));
