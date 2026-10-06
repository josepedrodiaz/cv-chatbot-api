// Lógica del hook PostToolUse de Claude Code (lo llama dogma-hook.sh).
// Si se editó el dogma: regenera el contexto del chatbot y avisa si el chatbot
// en vivo quedó atrás, para que no se te olvide deployar.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SYNC = join(dirname(fileURLToPath(import.meta.url)), 'sync-dogma.mjs');
const DEPLOY = 'cd ~/projects/cv-chatbot-api && npm run deploy';

let input;
try {
  input = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}
if (!/CV-base-ES\.yaml$/.test(input.tool_input?.file_path ?? '')) process.exit(0);

const run = (...args) => spawnSync(process.execPath, [SYNC, ...args], { encoding: 'utf8', timeout: 20000 });
const sync = run();
const status = run('--status');
const detail = [sync.stdout, status.stdout, status.stderr]
  .map((s) => (s || '').trim())
  .filter(Boolean)
  .join('\n');

let message;
let needsDeploy = false;
if (status.status === 1) {
  needsDeploy = true;
  message = `Tocaste el dogma y el chatbot en vivo quedó atrás. Falta deployar:\n  ${DEPLOY}\n\n${detail}`;
} else if (status.status === 0) {
  message = 'Tocaste el dogma. El chatbot en vivo ya coincide, no hay que deployar.';
} else {
  message = `Tocaste el dogma, pero no pude comparar con el chatbot en vivo. Probá: cd ~/projects/cv-chatbot-api && npm run status\n\n${detail}`;
}

console.log(
  JSON.stringify({
    systemMessage: message,
    hookSpecificOutput: {
      hookEventName: 'PostToolUse',
      additionalContext: needsDeploy
        ? `${message}\nAvisale a Pedro en tu respuesta que falta deployar el chatbot.`
        : message,
    },
  }),
);
