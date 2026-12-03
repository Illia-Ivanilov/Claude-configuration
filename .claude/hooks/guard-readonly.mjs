// PreToolUse(Bash|PowerShell): the reviewer and qa subagents are read-only. They have no Edit/Write tools, and this
// hook stops them from changing files or git state through the shell. Claude Code sends `agent_type` (the subagent's
// name) for tool calls made inside a subagent; the main session and other agents pass through.
import { readInput, block } from './lib.mjs';

const READ_ONLY_AGENTS = ['reviewer', 'qa'];

const { agent_type, tool_input = {} } = readInput();
if (!READ_ONLY_AGENTS.includes(agent_type)) process.exit(0);
// Quotes are dropped but their text is kept, so `bash -c "git commit"` or `"rm" x` are still seen. Errs on the safe
// side: a quoted `>` (e.g. in a grep pattern) also counts as a redirect.
// A quoted `git -C "a b"` path becomes one token first, so the subcommand after it is still found.
const cmd = String(tool_input.command || '')
  .replace(/(-C\s+)("[^"]*"|'[^']*')/g, '$1X')
  .replace(/["']/g, '');
// git plus any global options before the subcommand: -C <dir>, -c <key=value>, --git-dir=..., --no-pager, ...
const GIT = String.raw`\bgit(?:\s+(?:-[Cc]\s+\S+|--[\w-]+(?:=\S+)?))*\s+`;
const deny = (what) => block(`Blocked: the ${agent_type} agent is read-only (${what}). Report it instead; the coder makes changes.`);

const GIT_WRITE = new RegExp(GIT + '(add|commit|push|pull|merge|rebase|reset|restore|checkout|switch|stash|tag|cherry-pick|revert|rm|mv|apply|am|clean|init|config)\\b');
if (GIT_WRITE.test(cmd)) deny('git command that changes the repository');
const branch = cmd.match(new RegExp(GIT + 'branch\\b([^|;&\\n]*)'));
if (branch && branch[1].split(/\s+/).some((t) => t && (!t.startsWith('-') || /^(-[dDmMcCf]|--(delete|move|copy|force))$/.test(t)))) {
  deny('git branch that creates, renames or deletes a branch');
}

const SHELL_WRITE = [
  /\d?>>?\s*(?!&|\/dev\/null\b|\$null\b|nul\b)[^\s&|]/i, // redirect into a file (2>/dev/null, 2>&1, > $null are fine)
  /(^|[;&|(\n]\s*)(rm|rmdir|mv|cp|mkdir|touch|tee|chmod|truncate|dd)\b/,
  /\bsed\s+(-\w*\s+)*-i/,
  /\b(Remove-Item|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Rename-Item|Clear-Content)\b/i,
  /\b(npm|pnpm|yarn|bun)\s+(i|install|add|remove|rm|uninstall|update|up)\b/,
  /\bcargo\s+(add|remove|update|install|fmt(?![^|;&\n]*--check))\b/,
];
if (SHELL_WRITE.some((re) => re.test(cmd))) deny('shell command that writes or deletes files');
