// PreToolUse: stops Claude from reading/writing secret files (.env, keys, ...).
// Patterns = built-in defaults + secret-looking lines from .gitignore.
import fs from 'node:fs';
import path from 'node:path';
import { readInput, block, projectDir } from './lib.mjs';

const ALLOWED_BASENAME = /^\.env\.(example|sample|template)$/i;
const DEFAULTS = [
  '.env', '.env.*', '*.pem', '*.key', '*.p12', '*.pfx', '*.keystore',
  'id_rsa*', 'id_ed25519*', 'credentials.json', 'secrets.json',
];
// Substring match on purpose (catches `.envrc`, `apikey.txt`); virtualenv folders are the known false positive.
const GITIGNORE_HINT = /env|key|pem|secret|credential|token|p12|pfx/i;
const VIRTUALENV = /^\/?\.?(venv|env)\/?$/i; // Python virtualenv folders (`env/` included)

function globToRegex(glob) {
  const isDir = glob.endsWith('/');
  const body = glob.replace(/^\//, '').replace(/\/$/, '')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '\u0000')
    .replace(/(^|\/)\*/g, '$1\u0001') // a leading `*` needs at least one char: `*.key` must not match `jq .key`
    .replace(/\*/g, '[^/]*')
    .replace(/\u0001/g, '[^/]+')
    .replace(/\?/g, '[^/]')
    .replace(/\u0000/g, '.*');
  return new RegExp('(^|/)' + body + (isDir ? '(/|$)' : '$'), 'i');
}

function loadPatterns() {
  const list = [...DEFAULTS];
  try {
    const text = fs.readFileSync(path.join(projectDir(), '.gitignore'), 'utf8');
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || line.startsWith('!')) continue;
      if (GITIGNORE_HINT.test(line) && !VIRTUALENV.test(line)) list.push(line);
    }
  } catch {
    // no .gitignore yet - defaults only
  }
  return list.map(globToRegex);
}

function isSecret(p, patterns) {
  let norm = p.replace(/\\/g, '/').replace(/^["']+|["']+$/g, '');
  if (!norm) return false;
  const root = projectDir().replace(/\\/g, '/').toLowerCase();
  if (norm.toLowerCase().startsWith(root + '/')) norm = norm.slice(root.length + 1);
  const base = norm.split('/').pop();
  if (ALLOWED_BASENAME.test(base)) return false;
  return patterns.some((re) => re.test(norm));
}

const { tool_name, tool_input = {} } = readInput();
const candidates = [];

for (const key of ['file_path', 'path', 'notebook_path', 'glob']) {
  if (typeof tool_input[key] === 'string') candidates.push(tool_input[key]);
}
if (tool_name === 'Glob' && typeof tool_input.pattern === 'string') {
  candidates.push(tool_input.pattern);
}
// Commands that print environment variables (where the real secrets live at runtime).
const ENV_DUMP = [
  /(^|[;&|(\n]\s*)(printenv|env|set|export\s+-p|declare\s+-[px])\s*($|[;&|>\n)])/i,
  /\b(Get-ChildItem|gci|ls|dir|Get-Item|gi|Get-Content|gc|cat|type)\s+(-Path\s+)?env:/i,
  /\[(System\.)?Environment\]::GetEnvironmentVariables?\b/i,
  /\bdocker(-compose|\s+compose)?\s+(\S+\s+)*(config|inspect)\b/i,
  /\b(node|tsx|bun|deno)\b.*\s(-e|-p|--eval|--print)\b.*process\.env/i,
  /\$(env:|\{?)\w*(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|DSN|DATABASE_URL)\w*/i,
];

if ((tool_name === 'Bash' || tool_name === 'PowerShell') && typeof tool_input.command === 'string') {
  // Commit messages may mention ".env" or "printenv": in a `git commit` command, drop message text (-m values,
  // heredoc bodies, PowerShell here-strings) before scanning. Everything else, including commands chained after
  // git, is checked. ponytail: regex, not a shell lexer - a crafted quote/heredoc mix can still hide text; the
  // hooks guard against accidents (see README "Limits of the safety hooks").
  const raw = tool_input.command;
  const cmd = !/\bgit\s+(-C\s+\S+\s+)?commit\b/.test(raw) ? raw : raw
    .replace(/<<-?\s*['"]?(\w+)['"]?([^\n]*)\n[\s\S]*?\n\s*\1\s*(?=\n|$)/g, ' $2')
    .replace(/@'[\s\S]*?'@|@"[\s\S]*?"@/g, ' ')
    .replace(/(\s(?:-m|--message)[ =]\s*)(?:"(?:[^"\\]|\\.)*"|'[^']*')/g, '$1""');
  {
    candidates.push(...cmd.split(/[\s;&|<>()=,]+/).filter(Boolean));
    if (ENV_DUMP.some((re) => re.test(cmd))) {
      block(
        'Blocked: this command can print environment variables or secret values. ' +
          'Agents must not see secrets; check variable names in .env.example or ask the user.',
      );
    }
    // Recursive searches that ignore .gitignore read .env files too (the Grep tool and plain rg skip them).
    const RECURSIVE_SEARCH = [
      /\b[ef]?grep\b[^|;&\n]*\s(-\w*[rR]\w*|--recursive|--dereference-recursive)\b/,
      /\bfindstr\b[^|;&\n]*\s\/s\b/i,
      /\b(Select-String|sls)\b/i.test(cmd) && /-Recurse\b|\s-r\b/i,
      /\brg\b[^|;&\n]*\s(-u+|--no-ignore\S*)(\s|$)/,
      /\bgit\s+grep\b[^|;&\n]*--(untracked|no-index)\b/,
    ].filter(Boolean);
    const excludesEnv = /--exclude(-dir)?[=\s]+['"]?\.env/.test(cmd);
    if (!excludesEnv && RECURSIVE_SEARCH.some((re) => re.test(cmd))) {
      block(
        'Blocked: this recursive search also reads .env and other secret files. ' +
          "Use the Grep tool or plain rg (they respect .gitignore), or add --exclude='.env*'.",
      );
    }
  }
}

const patterns = loadPatterns();
for (const c of candidates) {
  if (isSecret(c, patterns)) {
    block(
      `Blocked: "${c}" looks like a secret file. Agents must not read or write it. ` +
        `Use .env.example for variable names; if a real value or file change is needed, ask the user to do it.`,
    );
  }
}
