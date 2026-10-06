// Genera context/dogma.generated.js a partir del CV base (el dogma).
//
//   node scripts/sync-dogma.mjs           escribe el archivo si cambió
//   node scripts/sync-dogma.mjs --check   no escribe; sale con 1 si el archivo generado está viejo
//   node scripts/sync-dogma.mjs --status  compara el dogma con el chatbot EN VIVO (/api/health)
//                                         0 = coincide, 1 = hay que deployar, 2 = no se pudo consultar
//
// El dogma vive en ~/cv/private/<año>/CV-base-ES.yaml (fuera de git, sin deploy).
// Se toma el año más nuevo que tenga el archivo. Para apuntar a otro:
//   DOGMA_FILE=/ruta/CV-base-ES.yaml node scripts/sync-dogma.mjs
//
// Email, teléfono y `contacto_por_empresa` no se copian nunca: el chatbot
// toma contactos con save_lead y no tiene que exponer los datos del CV.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'context', 'dogma.generated.js');
const PRIVATE = process.env.CV_PRIVATE_DIR || join(homedir(), 'cv', 'private');
const checkOnly = process.argv.includes('--check');
const statusOnly = process.argv.includes('--status');
const HEALTH_URL = process.env.CHATBOT_HEALTH_URL || 'https://cv-chatbot-api.vercel.app/api/health';
const DEPLOY_HINT = `cd ${ROOT} && npm run deploy`;

function findDogma() {
  if (process.env.DOGMA_FILE) return process.env.DOGMA_FILE;
  if (!existsSync(PRIVATE)) return null;
  const years = readdirSync(PRIVATE).filter((d) => /^\d{4}$/.test(d)).sort().reverse();
  for (const y of years) {
    const f = join(PRIVATE, y, 'CV-base-ES.yaml');
    if (existsSync(f)) return f;
  }
  return null;
}

const SOCIAL_URL = {
  linkedin: (u) => `https://www.linkedin.com/in/${u}`,
  github: (u) => `https://github.com/${u}`,
};

const ENTRY_KEYS = new Set([
  'company', 'position', 'location', 'start_date', 'end_date', 'summary', 'highlights',
  'name', 'label', 'details', 'institution', 'degree', 'area',
]);

const dates = (e) => {
  if (!e.start_date && !e.end_date) return '';
  const end = e.end_date === 'present' ? 'presente' : e.end_date;
  return [e.start_date, end].filter(Boolean).join(' a ');
};

function renderEntry(e, section) {
  if (typeof e === 'string') return e;
  const unknown = Object.keys(e).filter((k) => !ENTRY_KEYS.has(k));
  if (unknown.length) {
    console.warn(`aviso: "${section}" tiene campos que el generador no copia: ${unknown.join(', ')}`);
  }
  // Habilidades, Experiencia previa: una línea por entrada.
  if (e.label) return `- ${e.label}${e.details ? `: ${e.details}` : ''}`;

  const title = e.company || e.name || e.institution || '';
  const sub = [e.position, [e.degree, e.area].filter(Boolean).join(' en '), e.location, dates(e)]
    .filter(Boolean)
    .join(' · ');
  const lines = [`### ${title}`];
  if (sub) lines.push(sub);
  if (e.summary) lines.push(e.summary);
  for (const h of e.highlights || []) lines.push(`- ${h}`);
  return lines.join('\n');
}

function render(cv) {
  const out = [`# ${cv.name}`, cv.headline];
  if (cv.location) out.push(`Ubicación: ${cv.location}`);
  if (cv.website) out.push(`Sitio: ${cv.website}`);
  for (const s of cv.social_networks || []) {
    const url = (SOCIAL_URL[s.network.toLowerCase()] || ((u) => u))(s.username);
    out.push(`${s.network}: ${url}`);
  }
  for (const [section, items] of Object.entries(cv.sections || {})) {
    out.push('', `## ${section}`);
    const entries = items.map((e) => renderEntry(e, section));
    // Las listas "label: details" van pegadas; el resto, separado por línea en blanco.
    const compact = items.every((e) => typeof e === 'object' && e.label);
    out.push(entries.join(compact ? '\n' : '\n\n'));
  }
  return out.join('\n');
}

const escapeTemplate = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');

// Lo que el chatbot en vivo dice tener (api/health.js devuelve el hash del contexto con el que se deployó).
async function status(hash) {
  let res;
  try {
    res = await fetch(HEALTH_URL, { signal: AbortSignal.timeout(4000), cache: 'no-store' });
  } catch (err) {
    console.error(`chatbot: no pude consultar ${HEALTH_URL} (${err.message}).`);
    return 2;
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`chatbot: el health en vivo respondió ${res.status}. Revisá DEEPSEEK_API_KEY en Vercel.`);
    return 2;
  }
  if (!body.context) {
    console.error(`chatbot: el chatbot en vivo todavía no informa su versión. Hay que deployar: ${DEPLOY_HINT}`);
    return 1;
  }
  if (body.context !== hash) {
    console.error(`chatbot: DESACTUALIZADO. El dogma cambió y el chatbot en vivo sigue con la versión vieja. Hay que deployar: ${DEPLOY_HINT}`);
    return 1;
  }
  console.log('chatbot: en vivo coincide con el dogma');
  return 0;
}

const src = findDogma();
if (!src || !existsSync(src)) {
  console.error('No encuentro el dogma (CV-base-ES.yaml). Esperaba ~/cv/private/<año>/CV-base-ES.yaml.');
  console.error('Si está en otro lado: DOGMA_FILE=/ruta/CV-base-ES.yaml npm run sync');
  process.exit(statusOnly ? 2 : 1);
}

const doc = parse(readFileSync(src, 'utf8'));
if (!doc?.cv?.name || !doc.cv.sections) {
  console.error(`El dogma (${src}) no tiene la forma esperada (cv.name, cv.sections).`);
  process.exit(statusOnly ? 2 : 1);
}

const text = render(doc.cv);
const hash = createHash('sha256').update(text).digest('hex').slice(0, 12);

if (statusOnly) process.exit(await status(hash));

const next = `// GENERADO por scripts/sync-dogma.mjs desde el CV base (el dogma). No editar a mano:
// los cambios se pierden en la próxima sincronización. Para cambiar un dato, tocá el dogma.
export const dogmaHash = '${hash}';
export const dogmaContext = \`
${escapeTemplate(text)}
\`;
`;

const current = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
if (current === next) {
  console.log('chatbot: contexto al día con el dogma');
  process.exit(0);
}
if (checkOnly) {
  console.error('chatbot: el contexto está desactualizado respecto del dogma. Corré: npm run sync');
  process.exit(1);
}
writeFileSync(OUT, next);
console.log(`chatbot: contexto actualizado desde ${src}`);
