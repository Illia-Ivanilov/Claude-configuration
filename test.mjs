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
    console.log(`FAIL ${name}\n     ${process.env.TEST_VERBOSE ? e.stack : e.message.split('\n')[0]}`);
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
function install(preset, profile = 'web', attribution = 'off') {
  const dir = template(preset + profile + attribution);
  const r = run('node', ['init.mjs', preset, '--profile=' + profile, '--attribution=' + attribution], { cwd: dir, input: 'my-app\ny\nn\n' }); // name, fresh git, no /spec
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
check('CI: web gets the pnpm workflow, no project gets the template self-test', () => {
  for (const d of [lite, medium, hard]) {
    assert.match(read(d, '.github/workflows/ci.yml'), /pnpm run --if-present typecheck/);
    assert.ok(!exists(d, '.github/workflows/template-test.yml'));
  }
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
  assert.ok(!exists(g, '.github'), 'no CI and no empty .github for generic');
});
check('profiles: rust swaps in cargo, rust-analyzer-lsp, toolchain files and CI for every preset', () => {
  for (const preset of ['lite', 'medium', 'hard']) {
    const d = install(preset, 'rust');
    const s = JSON.parse(read(d, '.claude/settings.json'));
    assert.deepEqual(Object.keys(s.enabledPlugins).sort(), ['rust-analyzer-lsp@claude-plugins-official', 'security-guidance@claude-plugins-official'], preset);
    assert.ok(!Object.keys(s.extraKnownMarketplaces).length, preset);
    assert.ok(!s.permissions.allow.some((a) => a.includes('pnpm')), preset);
    for (const a of ['Bash(cargo test:*)', 'PowerShell(cargo clippy:*)', 'mcp__context7__*']) assert.ok(s.permissions.allow.includes(a), `${preset} ${a}`);
    const agents = fs.readdirSync(path.join(d, '.claude/agents')).map((f) => read(d, `.claude/agents/${f}`));
    const text = [read(d, 'CLAUDE.md'), read(d, 'docs/guidelines/coding.md'), read(d, 'docs/guidelines/testing.md'), ...agents].join('\n');
    assert.doesNotMatch(text, /playwright|pnpm|TypeScript|package\.json|\{\{CHECK_COMMAND\}\}/i, preset);
    assert.match(read(d, 'CLAUDE.md'), /`cargo fmt --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace`/, preset);
    assert.match(read(d, 'CLAUDE.md'), /\*\*Rust LSP\*\*/, preset);
    for (const p of ['rust-toolchain.toml', 'rustfmt.toml', '.cargo/config.toml', '.github/workflows/ci.yml']) assert.ok(exists(d, p), `${preset} ${p}`);
    assert.ok(!exists(d, 'profiles'), preset);
    assert.match(read(d, '.gitignore'), /^target\/$/m, preset);
    assert.match(read(d, '.github/workflows/ci.yml'), /cargo clippy[\s\S]*cargo audit/, preset);
    assert.ok(!exists(d, '.github/workflows/template-test.yml'), preset);
    assert.equal(JSON.parse(read(d, '.claude/template.json')).profile, 'rust');
  }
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
  for (const p of ['.claude/agents/planner.md', '.claude/agents/qa.md', '.claude/skills/run-stage', 'docs/SPEC.md', 'presets', 'init.mjs', 'test.mjs', 'LICENSE', 'CHANGELOG.md', 'assets', 'README.ru.md', 'README.uk.md'])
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
check('commit subject: a heredoc of a later chained command is not the subject', () => {
  assert.equal(hook(hard, 'guard-git.mjs', bash('git commit -q -m "docs: x" && gh pr create --body "$(cat <<\'EOF\'\n## What\nEOF\n)"')), 0);
  assert.equal(hook(hard, 'guard-git.mjs', bash('git commit -m "$(cat <<\'EOF\'\nfeat: x (S1-T1)\nEOF\n)"')), 0);
  assert.equal(hook(hard, 'guard-git.mjs', bash('git commit -m "$(cat <<\'EOF\'\nbad subject\nEOF\n)"')), 2);
  assert.equal(hook(hard, 'guard-git.mjs', bash('git commit -F - <<\'EOF\'\nbad subject\nEOF')), 2);
});
check('hard: push own branch allowed', () => assert.equal(hook(hard, 'guard-git.mjs', bash('git push -u origin HEAD')), 0));
check('rules follow the target repo (cd lite from a hard session)', () =>
  assert.equal(hook(hard, 'guard-git.mjs', bash(`cd "${lite}" && git commit -m 'feat: x'`)), 0));
check('rules follow the target repo (git -C lite from a hard session)', () =>
  assert.equal(hook(hard, 'guard-git.mjs', bash(`git -C "${lite}" commit -m 'feat: x'`)), 0));

check('git --output and its prefixes (write a file) blocked, --oneline allowed', () => {
  for (const c of ['git diff --output=x.patch', 'git diff --out=x', 'git log --outp x']) assert.equal(hook(hard, 'guard-git.mjs', bash(c)), 2, c);
  assert.equal(hook(hard, 'guard-git.mjs', bash('git log --oneline -5')), 0);
});

// AI attribution choice
check('attribution off (default): settings hide it, CLAUDE.md forbids it', () => {
  assert.deepEqual(JSON.parse(read(hard, '.claude/settings.json')).attribution, { commit: '', pr: '' });
  assert.match(read(hard, 'CLAUDE.md'), /carry no AI attribution/);
  assert.equal(JSON.parse(read(hard, '.claude/template.json')).aiAttribution, false);
});
check('attribution on: Claude Code defaults kept, guard-git allows the trailer, for every preset', () => {
  for (const preset of ['lite', 'medium', 'hard']) {
    const d = install(preset, 'web', 'on');
    assert.ok(!('attribution' in JSON.parse(read(d, '.claude/settings.json'))), preset);
    assert.match(read(d, 'CLAUDE.md'), /keep the AI attribution/, preset);
    assert.equal(JSON.parse(read(d, '.claude/template.json')).aiAttribution, true, preset);
    if (preset !== 'lite') git(d, 'switch', '-q', '-c', 'chore/x');
    assert.equal(hook(d, 'guard-git.mjs', bash('git commit -m "chore: x" -m "Co-Authored-By: Claude <noreply@anthropic.com>"')), 0, preset);
  }
});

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
const into = (preset, input) => run('node', [path.join(tpl, 'init.mjs'), preset, '--profile=web', '--attribution=off', '--into', repo], { input });

check('--into: first install adds files and merges .gitignore/.mcp.json', () => {
  const r = into('lite', 'proj\ny\nn\n'); // name, apply, no /spec
  assert.equal(r.status, 0, r.stderr);
  assert.ok(exists(repo, '.claude/agents/coder.md') && exists(repo, 'docs/PLAN.md') && exists(repo, 'CLAUDE.md'));
  assert.match(read(repo, '.gitignore'), /^dist\/$/m);
  assert.match(read(repo, '.gitignore'), /^\.env$/m);
  assert.deepEqual(Object.keys(JSON.parse(read(repo, '.mcp.json')).mcpServers).sort(), ['context7', 'mine']);
  assert.ok(!exists(repo, 'init.mjs') && !exists(repo, 'presets') && !exists(repo, 'README.md'));
});
check('version: the release tag is recorded in template.json', () => {
  const tagged = template('tagged');
  run('git', ['tag', 'v9.9.9'], { cwd: tagged });
  const r = run('node', ['init.mjs', 'lite', '--profile=web', '--attribution=off'], { cwd: tagged, input: 'my-app\nn\nn\n' }); // name, keep git history (the tag), no /spec
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(read(tagged, '.claude/template.json')).version, 'v9.9.9');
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

check('--into: rust profile config files belong to the project (an edited rustfmt.toml survives an update)', () => {
  const repoRs = path.join(tmp, 'existing-rs');
  fs.mkdirSync(repoRs);
  const intoRs = (input) => run('node', [path.join(tpl, 'init.mjs'), 'lite', '--profile=rust', '--attribution=off', '--into', repoRs], { input });
  let r = intoRs('proj\ny\nn\n'); // name, apply, no /spec
  assert.equal(r.status, 0, r.stderr);
  assert.ok(exists(repoRs, 'rustfmt.toml') && exists(repoRs, '.github/workflows/ci.yml') && exists(repoRs, '.cargo/config.toml'));
  assert.match(read(repoRs, '.gitignore'), /^target\/$/m);
  fs.writeFileSync(path.join(repoRs, 'rustfmt.toml'), 'edition = "2021"\n');
  r = intoRs('');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Already up to date/);
  assert.equal(read(repoRs, 'rustfmt.toml'), 'edition = "2021"\n');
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

check('secrets: a command chained after git is still checked', () => assert.equal(sec(bash('git status && cat .env')), 2));
check('secrets: commit message mentioning .env and printenv allowed', () =>
  assert.equal(sec(bash('git add -A && git commit -m "chore: ignore .env, no printenv"')), 0));
check('secrets: heredoc that writes .env blocked', () => assert.equal(sec(bash('cat <<EOF > .env\nA=1\nEOF')), 2));
check('secrets: jq .key allowed, server.key blocked', () => {
  assert.equal(sec(bash("jq '.key' a.json")), 0);
  assert.equal(sec(bash('cat server.key')), 2);
});
check('secrets: .venv/ and env/ in .gitignore do not block the virtualenv', () => {
  fs.appendFileSync(path.join(hard, '.gitignore'), '.venv/\nenv/\nsecrets/\n.envrc\n');
  assert.equal(sec(bash('.venv/bin/python -m pytest')), 0);
  assert.equal(sec(bash('env/bin/pip list')), 0);
  assert.equal(sec(bash('cat secrets/db.txt')), 2);
  assert.equal(sec(bash('cat .envrc')), 2);
});
check('secrets: message stripping only applies to git commit (quoted heredoc trick outside a commit is seen)', () =>
  assert.equal(sec(bash('echo "<<A\n" && cat .env && echo "\nA"')), 2));

// guard-readonly: reviewer and qa subagents cannot change files or git state through the shell
const ro = (agent_type, command) => hook(hard, 'guard-readonly.mjs', { agent_type, ...bash(command) });
check('readonly: qa/reviewer may read and run tests', () => {
  for (const c of ['git diff develop...HEAD', 'git log --oneline -5', 'git branch --show-current', 'pnpm test 2>&1 | tail -20', 'cargo fmt --check'])
    assert.equal(ro('qa', c), 0, c);
});
check('readonly: qa/reviewer cannot commit, branch, redirect, delete or install', () => {
  for (const c of ['git commit -m x', 'git branch new', 'echo x > a.txt', 'sed -i s/a/b/ f', 'rm -rf dist', 'pnpm add zod', 'Remove-Item x', 'bash -c "git commit -m x"', '"rm" -rf dist', 'git -C "a b" commit -m x', 'git -c user.name=x commit -m y', 'git --no-pager branch -D x', 'grep -C "3; git commit -m x" f'])
    assert.equal(ro('reviewer', c), 2, c);
});
check('readonly: main session and coder unaffected', () => {
  assert.equal(hook(hard, 'guard-readonly.mjs', bash('git commit -m x')), 0);
  assert.equal(ro('coder', 'rm -rf dist'), 0);
});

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

check('stop-check: an unchanged tree after a green run is not checked again', () => {
  const dir = path.join(tmp, 'npm-cache');
  const mark = path.join(tmp, 'npm-cache-runs');
  fs.mkdirSync(dir);
  run('git', ['init', '-q'], { cwd: dir });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { typecheck: `node -e "require('fs').appendFileSync(process.env.MARK, 'x')"` } }));
  fs.writeFileSync(path.join(dir, 'a.ts'), '');
  const go = () => run('node', [path.join(hard, '.claude/hooks/stop-check.mjs')], { input: '{}', env: { ...env, CLAUDE_PROJECT_DIR: dir, MARK: mark } });
  assert.equal(go().status, 0);
  assert.equal(go().status, 0);
  assert.equal(fs.readFileSync(mark, 'utf8'), 'x', 'second run skipped');
  fs.writeFileSync(path.join(dir, 'a.ts'), 'export {};');
  assert.equal(go().status, 0);
  assert.equal(fs.readFileSync(mark, 'utf8'), 'xx', 'a change runs the checks again');
});

// Rust stop-check. The real cargo may not be installed, so the CARGO env var points at node: `node clippy ...` exits 1,
// a stand-in for a failing check.
const stop = (dir, extraEnv) => run('node', [path.join(hard, '.claude/hooks/stop-check.mjs')], { input: '{}', env: { ...env, CLAUDE_PROJECT_DIR: dir, ...extraEnv } });
const rustProject = (name, cargoDir = '.') => {
  const dir = path.join(tmp, name);
  fs.mkdirSync(path.join(dir, cargoDir, 'src'), { recursive: true });
  run('git', ['init', '-q'], { cwd: dir });
  fs.writeFileSync(path.join(dir, cargoDir, 'Cargo.toml'), '[package]\nname = "x"\nversion = "0.1.0"\nedition = "2021"\n');
  fs.writeFileSync(path.join(dir, cargoDir, 'src/main.rs'), 'fn main() {}\n');
  return dir;
};
check('stop-check: a failing cargo check blocks', () => {
  const r = stop(rustProject('rs'), { CARGO: process.execPath });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /"cargo clippy" failed/);
});
check('stop-check: a timeout only warns', () => {
  const r = stop(rustProject('rs-timeout'), { CARGO: process.execPath, STOP_CHECK_BUDGET_MS: '1' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /timed out|time budget/);
});
check('stop-check: a missing cargo only warns', () => {
  const r = stop(rustProject('rs-missing'), { CARGO: 'no-such-cargo-binary' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /not installed/);
});
check('stop-check: no Rust files changed, nothing runs', () => {
  const dir = rustProject('rs-clean');
  run('git', ['add', '-A'], { cwd: dir });
  run('git', ['commit', '-q', '-m', 'x'], { cwd: dir });
  assert.equal(stop(dir, { CARGO: process.execPath }).status, 0);
});
check('stop-check: both stacks run (JS passes, Rust in src-tauri fails)', () => {
  const dir = rustProject('both', 'src-tauri');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { typecheck: 'exit 0' } }));
  fs.writeFileSync(path.join(dir, 'a.ts'), '');
  const r = stop(dir, { CARGO: process.execPath });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /"cargo clippy" failed/);
});

// format-lint for .rs needs the real rustfmt
if (run('rustfmt', ['--version'], { shell: true }).status === 0) {
  const rs = rustProject('fmt');
  // The Rust project has no .claude/hooks of its own: run the installed template's hook against it.
  const fmt = (file) =>
    run('node', [path.join(hard, '.claude/hooks/format-lint.mjs')], {
      input: JSON.stringify({ tool_input: { file_path: file } }),
      env: { ...env, CLAUDE_PROJECT_DIR: rs },
    }).status;
  check('format-lint: rustfmt formats a .rs file', () => {
    const f = path.join(rs, 'src/main.rs');
    fs.writeFileSync(f, 'fn main(){let x=1;}\n');
    assert.equal(fmt(f), 0);
    assert.match(fs.readFileSync(f, 'utf8'), /fn main\(\) \{\n    let x = 1;\n\}/);
  });
  check('format-lint: a .rs syntax error blocks', () => {
    const f = path.join(rs, 'src/main.rs');
    fs.writeFileSync(f, 'fn main( {\n');
    assert.equal(fmt(f), 2);
  });
} else {
  console.log('skip format-lint .rs tests (rustfmt not installed)');
}

// Translations keep the same structure as README.md: heading levels in order, code blocks, <details>, table rows, links
// to the other languages. A forgotten section or a stale translation fails here.
check('README translations match README.md in structure', () => {
  const shape = (f) => {
    const text = fs.readFileSync(path.join(src, f), 'utf8');
    const outside = text.split(/^```.*$/m).filter((_, i) => i % 2 === 0).join('\n'); // drop code block bodies
    return {
      headings: (outside.match(/^#{1,6} /gm) || []).map((h) => h.trim()).join(' '),
      codeBlocks: (text.match(/^```/gm) || []).length,
      details: (text.match(/<details>/g) || []).length,
      tableRows: (outside.match(/^\|/gm) || []).length,
    };
  };
  const en = shape('README.md');
  for (const f of ['README.ru.md', 'README.uk.md']) {
    assert.deepEqual(shape(f), en, f);
    for (const other of ['README.md', 'README.ru.md', 'README.uk.md'].filter((o) => o !== f)) assert.match(read(src, f), new RegExp(`\\]\\(${other.replace('.', '\\.')}\\)`), `${f} links ${other}`);
  }
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
