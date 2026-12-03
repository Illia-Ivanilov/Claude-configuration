// PreToolUse(Bash|PowerShell): blocks risky git commands and enforces the project git flow.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { readInput, block, projectDir } from './lib.mjs';

const { tool_name, tool_input = {}, cwd = process.cwd() } = readInput();
if (tool_name !== 'Bash' && tool_name !== 'PowerShell') process.exit(0);
const cmd = String(tool_input.command || '');
if (!/\bgit\b/.test(cmd)) process.exit(0);

const has = (re) => re.test(cmd);
const sh = (c, dir) => {
  try {
    return execSync(c, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};

// The repo the command acts on: `git -C <dir>` or a leading `cd <dir> &&|;`, else the session cwd.
// ponytail: only the first -C/cd is honoured; chained cd's into several repos are judged by the first.
const target = cmd.match(/\bgit\s+-C\s+("[^"]+"|'[^']+'|\S+)/) || cmd.match(/^\s*(?:cd|Set-Location)\s+("[^"]+"|'[^']+'|[^\s;&]+)\s*(?:&&|;)/i);
const unquote = (p) => p.replace(/^["']|["']$/g, '').replace(/^\/([a-z])(?=\/|$)/i, '$1:'); // Git Bash /d/x -> d:/x
const dir = target ? path.resolve(cwd, unquote(target[1])) : cwd;
const repoRoot = sh('git rev-parse --show-toplevel', dir);

// Rules: the target repo's own config if it has this setup, else the session project's.
const rulesRoot = repoRoot && fs.existsSync(path.join(repoRoot, '.claude/hooks')) ? repoRoot : projectDir();
const rules = { protected: ['main', 'master', 'develop'], requireTaskId: true };
try {
  Object.assign(rules, JSON.parse(fs.readFileSync(path.join(rulesRoot, '.claude/hooks/git-rules.json'), 'utf8')));
} catch {
  // no overrides - defaults
}
const NAMES = rules.protected.join('|') || '(?!)'; // (?!) never matches: nothing protected
const PROTECTED = new RegExp(`^(${NAMES})$`);
const currentBranch = () => sh('git rev-parse --abbrev-ref HEAD', dir);

// git diff/log are allowlisted with any arguments; --output (or a prefix git accepts, like --out=) writes files.
if (has(/\bgit\b[^|;&\n]*\s--ou(t(p(u(t)?)?)?)?(=|\s|$)/)) block('Blocked: git --output writes a file. Print to stdout instead.');
if (has(/--no-verify\b/)) block('Blocked: --no-verify skips checks. Fix the problem instead.');
if (has(/\bgit\s+(-C\s+\S+\s+)?reset\s+.*--hard/)) block('Blocked: git reset --hard destroys work. Ask the user.');
if (has(/\bgit\s+(-C\s+\S+\s+)?clean\s+(-\w*f|--force)/)) block('Blocked: git clean -f deletes untracked files. Ask the user.');
if (has(/\bgit\s+(-C\s+\S+\s+)?(checkout\s+(--\s+)?\.|restore\s+(--\S+\s+)*\.)(\s|$)/)) block('Blocked: this would discard all local changes. Ask the user.');
if (has(/\bgit\s+(-C\s+\S+\s+)?branch\s+(-D\b|--delete\s+--force)/)) block('Blocked: git branch -D. Ask the user.');
if (has(/\bgit\s+(-C\s+\S+\s+)?stash\s+(drop|clear)\b/)) block('Blocked: git stash drop/clear. Ask the user.');
if (has(/\bgit\s+(-C\s+\S+\s+)?rebase\b/)) block('Blocked: project rule is no rebase (regular merge commits). Ask the user.');

const branch = currentBranch();

if (has(/\bgit\s+(-C\s+\S+\s+)?push\b/)) {
  const push = cmd.slice(cmd.search(/\bgit\s+(-C\s+\S+\s+)?push\b/)).split(/&&|\|\||;|\n/)[0];
  if (/(^|\s)(-f|--force|--mirror|--delete|-d)(\s|$)/.test(push)) {
    block('Blocked: force/delete push. Use --force-with-lease only after asking the user.');
  }
  if (new RegExp(`(^|\\s|:)(${NAMES})(\\s|$)|refs/heads/(${NAMES})`).test(push)) {
    block(`Blocked: never push to ${rules.protected.join('/')}. Push your own feat/* or chore/* branch; humans merge.`);
  }
  const args = push.replace(/\bgit\s+-C\s+("[^"]+"|'[^']+'|\S+)/, 'git').split(/\s+/).slice(2).filter((t) => !t.startsWith('-'));
  // No refspec, or HEAD (= current branch), pushes the branch we are on.
  if ((args.length <= 1 || args.slice(1).some((r) => /^\+?HEAD$/.test(r))) && PROTECTED.test(branch)) {
    block(`Blocked: you are on ${branch}; pushing it is not allowed. Work on a feat/* or chore/* branch.`);
  }
}

if (PROTECTED.test(branch) && has(/\bgit\s+(-C\s+\S+\s+)?(commit|merge|cherry-pick|revert)\b/)) {
  block(`Blocked: do not commit or merge on ${branch}. Create a feat/* or chore/* branch first; humans merge into develop.`);
}

if (has(/\bgit\s+(-C\s+\S+\s+)?commit\b/)) {
  if (!rules.aiAttribution && /co-authored-by:[^\n]*(claude|anthropic)|noreply@anthropic\.com|generated with[^\n]*claude/i.test(cmd)) {
    block('Blocked: no AI attribution in commits (no Co-Authored-By: Claude / "Generated with Claude Code"). Remove that line.');
  }
  // Look from `git commit` on and take the message form that comes first, so a heredoc of a later chained command
  // (e.g. `gh pr create --body "$(cat <<'EOF' ...`) is not read as the commit subject.
  const part = cmd.slice(cmd.search(/\bgit\s+(-C\s+\S+\s+)?commit\b/));
  const heredoc = part.match(/<<\s*['"]?(\w+)['"]?\r?\n([^\r\n]*)/);
  const hereString = part.match(/@['"]\r?\n([^\r\n]*)/); // PowerShell -m @'...'@
  const msg = part.match(/(?:-m|--message)[ =]\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/);
  const msgText = msg && (msg[1] ?? msg[2] ?? '');
  const first = [heredoc, hereString, msg].filter(Boolean).sort((a, b) => a.index - b.index)[0];
  let subject;
  if (first === msg && !/<<|^@['"]/.test(msgText)) subject = msgText.split(/\r?\n/)[0].trim();
  else if (heredoc && (first === heredoc || first === msg)) subject = heredoc[2].trim(); // -m "$(cat <<'EOF' ...)"
  else if (hereString) subject = hereString[1].trim();
  if (subject) {
    const m = subject.match(/^(feat|fix|docs|chore|refactor|test|perf|build|ci|style|revert)(\([\w\-\/.]+\))?!?: \S/);
    if (!m) {
      block(`Blocked: commit subject must be Conventional Commits, e.g. "feat(search): tsvector migration (S3-T12)". Got: "${subject}"`);
    }
    if (rules.requireTaskId && /^(feat|fix|refactor|test|perf)\b/.test(subject) && !/\(S\d+-T\d+\)\s*$/.test(subject)) {
      block(`Blocked: feat/fix/refactor/test/perf commits need the task id at the end, e.g. "(S3-T12)". Got: "${subject}"`);
    }
    if (subject.length > 100) block('Blocked: commit subject is longer than 100 characters.');
  }
}
