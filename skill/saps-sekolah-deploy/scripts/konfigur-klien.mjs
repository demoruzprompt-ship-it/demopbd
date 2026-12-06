#!/usr/bin/env node
// Point a copy of the repo at a client's Worker name and KV namespace id (edits wrangler.jsonc only).
// Usage: node konfigur-klien.mjs --repo /path/to/repo --name saps-sekolahx --kv <32-hex-kv-id> [--dry]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const a = process.argv.slice(2);
const arg = (k) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : undefined; };
const repo = arg('repo') || '.'; const name = arg('name'); const kv = arg('kv'); const dry = a.includes('--dry');
if (!name || !kv) { console.error('Usage: node konfigur-klien.mjs --repo <dir> --name <worker-name> --kv <kv-id> [--dry]'); process.exit(2); }
if (!/^[a-z0-9][a-z0-9-]{1,62}$/.test(name)) { console.error('Worker name: lowercase letters, digits, hyphen (2 to 63 chars).'); process.exit(2); }
if (!/^[0-9a-f]{32}$/.test(kv)) { console.error('KV id must be 32 hex characters (from `wrangler kv namespace create`).'); process.exit(2); }

const f = join(repo, 'wrangler.jsonc');
let s = readFileSync(f, 'utf8');
const sebelum = s;
if (!/"name":\s*"[^"]*"/.test(s)) { console.error('wrangler.jsonc has no "name"'); process.exit(1); }
s = s.replace(/("name":\s*")[^"]*(")/, `$1${name}$2`);
if (!/"kv_namespaces":\s*\[\s*\{[^}]*"id":\s*"[^"]*"/.test(s)) { console.error('wrangler.jsonc has no kv_namespaces id'); process.exit(1); }
s = s.replace(/("kv_namespaces":\s*\[\s*\{[^}]*"id":\s*")[^"]*(")/, `$1${kv}$2`);
if (!/"keep_vars":\s*true/.test(s)) console.warn('WARNING: keep_vars is not true; redeploys may wipe dashboard variables.');
console.log(s === sebelum ? 'No change (already set).' : dry ? 'Dry run, would change wrangler.jsonc.' : 'Updated wrangler.jsonc.');
if (!dry && s !== sebelum) writeFileSync(f, s);
