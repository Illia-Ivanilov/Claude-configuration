import fs from 'node:fs';

export function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

// Exit code 2 = block the action; stderr is shown to Claude.
export function block(message) {
  process.stderr.write(message + '\n');
  process.exit(2);
}

export const projectDir = () => process.env.CLAUDE_PROJECT_DIR || process.cwd();
