#!/usr/bin/env node
// CI helper: find the D1 database `lga-db` (create it once if missing, Eastern Europe location hint)
// and write its id into apps/worker/wrangler.jsonc in the CI checkout. Never prints secrets.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const NAME = 'lga-db';
const CONFIG = new URL('../apps/worker/wrangler.jsonc', import.meta.url);
const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';
const opts = { cwd: new URL('../apps/worker/', import.meta.url).pathname, encoding: 'utf8' };

function wrangler(args) {
  return execFileSync('npx', ['wrangler', ...args], { ...opts, stdio: ['ignore', 'pipe', 'inherit'] });
}

function findId() {
  const list = JSON.parse(wrangler(['d1', 'list', '--json']));
  const db = list.find((d) => d.name === NAME);
  return db ? db.uuid : null;
}

let id = findId();
if (!id) {
  console.log(`D1 database ${NAME} not found — creating (Workers Free, location hint eeur).`);
  wrangler(['d1', 'create', NAME, '--location', 'eeur']);
  id = findId();
}
if (!id || !/^[0-9a-f-]{36}$/.test(id)) {
  console.error('Could not resolve D1 database id');
  process.exit(1);
}

const text = readFileSync(CONFIG, 'utf8');
if (!text.includes(PLACEHOLDER)) {
  console.error('Placeholder database_id not found in wrangler.jsonc');
  process.exit(1);
}
writeFileSync(CONFIG, text.replace(PLACEHOLDER, id));
console.log(`D1 ${NAME} resolved.`);
