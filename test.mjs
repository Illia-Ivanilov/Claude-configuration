#!/usr/bin/env node
// Template self-test: `node test.mjs`. Installs each preset into a temp copy and checks init and the hooks.
// Run it after changing presets, init.mjs or hooks. init.mjs deletes this file from new projects.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const src = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-config-'));
const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const run = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', env, ...opts });
const git = (dir, ...args) => run('git', args, { cwd: dir }).stdout.trim();

let failed = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${e.message.split('\n')[0]}`);
  }
}

// A copy of the template as if freshly cloned (own git repo with one commit).
function template(name) {
  const dir = path.join(tmp, name);
  fs.cpSync(src, dir, { recursive: true, filter: (p) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(p.slice(src.length)) });
  run('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  run('git', ['add', '-A'], { cwd: dir });
  run('git', ['commit', '-q', '-m', 'template'], { cwd: dir });
  return dir;
}
function install(preset, profile = 'web') {
  const dir = template(preset + profile);
  const r = run('node', ['init.mjs', preset, '--profile=' + profile], { cwd: dir, input: 'my-app\ny\nn\n' }); // name, fresh git, no /spec
  assert.equal(r.status, 0, r.stderr);
  return dir;
}

// Runs a hook the way Claude Code does: JSON on stdin, exit 2 = blocked.
const hook = (project, file, toolInput, cwd = project) =>
  run('node', [path.join(project, '.claude/hooks', file)], {
    input: JSON.stringify({ cwd, ...toolInput }),
    env: { ...env, CLAUDE_PROJECT_DIR: project },
  }).status;
const bash = (command) => ({ tool_name: 'Bash', tool_input: { command } });
const exists = (dir, p) => fs.existsSync(path.join(dir, p));

const lite = install('lite');
const medium = install('medium');
const hard = install('hard');
const read = (dir, p) => fs.readFileSync(path.join(dir, p), 'utf8');

check('all presets: Context7 in .mcp.json, preset recorded in template.json', () => {
  for (const [dir, p] of [[lite, 'lite'], [medium, 'medium'], [hard, 'hard']]) {
    assert.ok(JSON.parse(read(dir, '.mcp.json')).mcpServers.context7, `${p} .mcp.json`);
    assert.equal(JSON.parse(read(dir, '.claude/template.json')).preset, p);
  }
});
check('profiles: web keeps UI plugins and the Playwright qa step', () => {
  const s = JSON.parse(read(hard, '.claude/settings.json'));
  assert.ok(s.enabledPlugins['impeccable@impeccable'] && s.enabledPlugins['typescript-lsp@claude-plugins-official']);
  assert.match(read(hard, '.claude/agents/qa.md'), /playwright/);
  assert.equal(JSON.parse(read(hard, '.claude/template.json')).profile, 'web');
  assert.ok(!exists(hard, 'profiles'));
});
check('profiles: generic drops web plugins, pnpm, Playwright and TypeScript text', () => {
  const g = install('hard', 'generic');
  const s = JSON.parse(read(g, '.claude/settings.json'));
  assert.deepEqual(Object.keys(s.enabledPlugins), ['security-guidance@claude-plugins-official']);
  assert.ok(!s.extraKnownMarketplaces || !Object.keys(s.extraKnownMarketplaces).length);
  assert.ok(!s.permissions.allow.some((a) => a.includes('pnpm')) && s.permissions.allow.includes('mcp__context7__*'));
  const text = read(g, '.claude/agents/qa.md') + read(g, 'CLAUDE.md') + read(g, 'docs/guidelines/coding.md');
  assert.doesNotMatch(text, /playwright|pnpm|TypeScript/i);
  assert.match(read(g, 'CLAUDE.md'), /\{\{CHECK_COMMAND\}\}/);
  assert.match(read(g, '.claude/agents/qa.md'), /^4\. Report/m);
  assert.equal(JSON.parse(read(g, '.claude/template.json')).profile, 'generic');
});
check('medium: spec flow without qa, on main', () => {
  for (const p of ['.claude/agents/planner.md', '.claude/agents/reviewer.md', '.claude/skills/run-stage/SKILL.md', '.claude/skills/prepare-mr/SKILL.md', 'docs/SPEC.md'])
    assert.ok(exists(medium, p), p);
  assert.ok(!exists(medium, '.claude/agents/qa.md'));
  assert.equal(git(medium, 'branch', '--show-current'), 'main');
  assert.doesNotMatch(read(medium, '.claude/skills/run-stage/SKILL.md') + read(medium, 'CLAUDE.md'), /\bdevelop\b|\bqa\b|Sx-Ty/);
});

check('lite: has its files, hard-only files removed', () => {
  for (const p of ['.claude/agents/coder.md', '.claude/agents/reviewer.md', '.claude/skills/spec/SKILL.md', 'docs/PLAN.md']) assert.ok(exists(lite, p), p);
  for (const p of ['.claude/agents/planner.md', '.claude/agents/qa.md', '.claude/skills/run-stage', 'docs/SPEC.md', 'presets', 'init.mjs', 'test.mjs'])
    assert.ok(!exists(lite, p), p);
  assert.match(fs.readFileSync(path.join(lite, 'docs/PLAN.md'), 'utf8'), /my-app/);
});
check('lite: one commit on main', () => {
  assert.equal(git(lite, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(git(lite, 'branch', '--show-current'), 'main');
});
check('hard: has full flow files', () => {
  for (const p of ['.claude/agents/planner.md', '.claude/agents/qa.md', '.claude/skills/run-stage/SKILL.md', '.claude/skills/spec/SKILL.md', 'docs/SPEC.md'])
    assert.ok(exists(hard, p), p);
  for (const p of ['presets', 'init.mjs', 'test.mjs', '.claude/hooks/git-rules.json']) assert.ok(!exists(hard, p), p);
});
check('hard: one commit, on develop', () => {
  assert.equal(git(hard, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(git(hard, 'branch', '--show-current'), 'develop');
});

// guard-git
check('lite: feat commit on main allowed', () => assert.equal(hook(lite, 'guard-git.mjs', bash("git commit -m 'feat: hero'")), 0));
check('lite: commit with Co-Authored-By Claude blocked', () =>
  assert.equal(hook(lite, 'guard-git.mjs', bash('git commit -m "feat: hero" -m "Co-Authored-By: Claude <noreply@anthropic.com>"')), 2));
check('lite: force push blocked', () => assert.equal(hook(lite, 'guard-git.mjs', bash('git push --force')), 2));
check('hard: commit on develop blocked', () => assert.equal(hook(hard, 'guard-git.mjs', bash("git commit -m 'chore: x'")), 2));
check('hard: push origin HEAD on develop blocked', () => assert.equal(hook(hard, 'guard-git.mjs', bash('git push origin HEAD')), 2));
check('hard: push origin main blocked', () => assert.equal(hook(hard, 'guard-git.mjs', bash('git push origin main')), 2));
git(hard, 'switch', '-q', '-c', 'feat/fr-1-1-x');
check('hard: feat without task id blocked', () => assert.equal(hook(hard, 'guard-git.mjs', bash("git commit -m 'feat: x'")), 2));
check('hard: feat with task id allowed', () => assert.equal(hook(hard, 'guard-git.mjs', bash("git commit -m 'feat: x (S1-T1)'")), 0));
check('hard: push own branch allowed', () => assert.equal(hook(hard, 'guard-git.mjs', bash('git push -u origin HEAD')), 0));
check('rules follow the target repo (cd lite from a hard session)', () =>
  assert.equal(hook(hard, 'guard-git.mjs', bash(`cd "${lite}" && git commit -m 'feat: x'`)), 0));
check('rules follow the target repo (git -C lite from a hard session)', () =>
  assert.equal(hook(hard, 'guard-git.mjs', bash(`git -C "${lite}" commit -m 'feat: x'`)), 0));

check('medium: commit on main blocked', () => assert.equal(hook(medium, 'guard-git.mjs', bash("git commit -m 'feat: x'")), 2));
git(medium, 'switch', '-q', '-c', 'feat/x');
check('medium: feat without task id allowed on a branch', () => assert.equal(hook(medium, 'guard-git.mjs', bash("git commit -m 'feat: x'")), 0));

// --into: install into an existing repo, then update it to another preset
const tpl = template('tpl');
const tplFiles = fs.readdirSync(tpl).sort().join();
const repo = path.join(tmp, 'existing');
fs.mkdirSync(path.join(repo, '.claude/agents'), { recursive: true });
fs.writeFileSync(path.join(repo, '.gitignore'), 'dist/\n');
fs.writeFileSync(path.join(repo, '.mcp.json'), JSON.stringify({ mcpServers: { mine: { type: 'http', url: 'http://localhost' } } }));
fs.writeFileSync(path.join(repo, '.claude/agents/mine.md'), 'my agent');
const into = (preset, input) => run('node', [path.join(tpl, 'init.mjs'), preset, '--profile=web', '--into', repo], { input });

check('--into: first install adds files and merges .gitignore/.mcp.json', () => {
  const r = into('lite', 'proj\ny\nn\n'); // name, apply, no /spec
  assert.equal(r.status, 0, r.stderr);
  assert.ok(exists(repo, '.claude/agents/coder.md') && exists(repo, 'docs/PLAN.md') && exists(repo, 'CLAUDE.md'));
  assert.match(read(repo, '.gitignore'), /^dist\/$/m);
  assert.match(read(repo, '.gitignore'), /^\.env$/m);
  assert.deepEqual(Object.keys(JSON.parse(read(repo, '.mcp.json')).mcpServers).sort(), ['context7', 'mine']);
  assert.ok(!exists(repo, 'init.mjs') && !exists(repo, 'presets') && !exists(repo, 'README.md'));
});
check('--into: template folder untouched', () => assert.equal(fs.readdirSync(tpl).sort().join(), tplFiles));
check('--into: update to hard keeps CLAUDE.md and own agent, refreshes and removes managed files', () => {
  fs.writeFileSync(path.join(repo, 'CLAUDE.md'), 'my rules');
  fs.writeFileSync(path.join(repo, '.claude/agents/coder.md'), 'edited');
  const r = into('hard', 'y\n'); // apply
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read(repo, 'CLAUDE.md'), 'my rules');
  assert.equal(read(repo, '.claude/agents/mine.md'), 'my agent');
  assert.equal(read(repo, '.claude/agents/coder.md'), read(tpl, '.claude/agents/coder.md'));
  assert.ok(exists(repo, '.claude/agents/qa.md'));
  assert.ok(!exists(repo, '.claude/hooks/git-rules.json'), 'lite git rules removed');
  assert.equal(JSON.parse(read(repo, '.claude/template.json')).preset, 'hard');
});
check('--into: second run is a no-op and defaults to the installed preset', () => {
  const r = run('node', [path.join(tpl, 'init.mjs'), '--into', repo], { input: '\n' }); // accept default preset
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Already up to date/);
});

if (process.platform === 'win32') {
  const msys = lite.replace(/^([A-Z]):/i, (_, d) => `/${d.toLowerCase()}`).replace(/\\/g, '/');
  check('rules follow the target repo (Git Bash /c/... path)', () =>
    assert.equal(hook(hard, 'guard-git.mjs', bash(`cd "${msys}" && git commit -m 'feat: x'`)), 0));
}

// guard-secrets
const sec = (toolInput) => hook(hard, 'guard-secrets.mjs', toolInput);
check('secrets: Read .env blocked', () => assert.equal(sec({ tool_name: 'Read', tool_input: { file_path: '.env' } }), 2));
check('secrets: Read .env.example allowed', () => assert.equal(sec({ tool_name: 'Read', tool_input: { file_path: '.env.example' } }), 0));
check('secrets: cat .env.production blocked', () => assert.equal(sec(bash('cat config/.env.production')), 2));
check('secrets: printenv blocked', () => assert.equal(sec(bash('printenv')), 2));
check('secrets: grep -rn blocked', () => assert.equal(sec(bash('grep -rn API_KEY .')), 2));
check('secrets: grep -rn with --exclude=.env* allowed', () => assert.equal(sec(bash("grep -rn API_KEY --exclude='.env*' .")), 0));
check('secrets: rg allowed, rg -uu blocked', () => {
  assert.equal(sec(bash('rg API_KEY')), 0);
  assert.equal(sec(bash('rg -uu API_KEY')), 2);
});
check('secrets: Select-String -Recurse blocked', () =>
  assert.equal(sec({ tool_name: 'PowerShell', tool_input: { command: 'Get-ChildItem -Recurse | Select-String API_KEY' } }), 2));

// stop-check picks the package manager from the lockfile (none = npm)
check('stop-check: runs npm scripts in an npm project and blocks on failure', () => {
  const dir = path.join(tmp, 'npm');
  fs.mkdirSync(dir);
  run('git', ['init', '-q'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { typecheck: 'exit 1' } }));
  fs.writeFileSync(path.join(dir, 'a.ts'), '');
  const r = run('node', [path.join(hard, '.claude/hooks/stop-check.mjs')], { input: '{}', env: { ...env, CLAUDE_PROJECT_DIR: dir } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /"npm run typecheck" failed/);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
