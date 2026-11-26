#!/usr/bin/env node
// Repository guard (CI): TLS-bypass flags, obvious secrets and money/time anti-patterns that ESLint
// cannot see (YAML, shell, SQL, HTML). Exits 1 on any finding. Docs are excluded (they describe the bans).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'dist-types', '.wrangler', 'docs', 'coverage']);
const SELF = 'scripts/check-forbidden.mjs';

const RULES = [
  { re: /NODE_TLS_REJECT_UNAUTHORIZED\s*[:=]\s*['"]?0/, msg: 'TLS verification disabled (NODE_TLS_REJECT_UNAUTHORIZED=0)' },
  { re: /rejectUnauthorized\s*:\s*false/, msg: 'TLS verification disabled (rejectUnauthorized: false)' },
  { re: /verify_ssl_certs\s*=\s*False/, msg: 'TLS verification disabled (verify_ssl_certs=False)' },
  { re: /curl\s[^\n]*\s(-k|--insecure)\b/, msg: 'curl --insecure' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, msg: 'private key material' },
  { re: /\b(ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}/, msg: 'GitHub token' },
  { re: /\bPassport(Access|Refresh)Token=[A-Za-z0-9._-]{16,}/, msg: 'Lenta passport token value' },
  { re: /\bUtk_SessionToken=[A-Za-z0-9._-]{16,}/, msg: 'Lenta session token value' },
  { re: /\bREAL\b[^\n]*(kopeck|amount|price|sum)/i, msg: 'REAL column for money (use INTEGER kopecks)', ext: ['.sql'] },
];

const EXT = new Set(['.ts', '.js', '.mjs', '.cjs', '.json', '.jsonc', '.yml', '.yaml', '.sql', '.html', '.sh', '.toml', '.md']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) yield* walk(p);
    else yield p;
  }
}

let findings = 0;
for (const file of walk(ROOT)) {
  const rel = relative(ROOT, file);
  if (rel === SELF) continue;
  const ext = rel.slice(rel.lastIndexOf('.'));
  if (!EXT.has(ext)) continue;
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    for (const r of RULES) {
      if (r.ext && !r.ext.includes(ext)) continue;
      if (r.re.test(line)) {
        findings++;
        console.error(`${rel}:${i + 1}: ${r.msg}`);
      }
    }
  });
}

if (findings) {
  console.error(`check-forbidden: ${findings} finding(s)`);
  process.exit(1);
}
console.log('check-forbidden: OK');
