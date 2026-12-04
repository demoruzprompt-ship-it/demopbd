// Satu-satunya modul yang bercakap dengan Google Sheets (TRD seksyen 9).
// Semua tulisan guna valueInputOption=RAW supaya "=..." tak jadi formula.
import { b64urlEncode, utf8 } from './util.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const RETRY_STATUS = new Set([429, 500, 502, 503, 504]);
const MAX_TRIES = 5;

let memToken = null; // { token, exp(ms) }

export class SheetsError extends Error {
  constructor(status, mesej) {
    super(mesej);
    this.name = 'SheetsError';
    this.status = status;
  }
}

export function pemToDer(pem) {
  const body = String(pem)
    .replace(/\\n/g, '\n') // secret kadang-kadang disimpan dengan \n literal
    .replace(/-----[^-]+-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function signServiceJwt(env, nowSec) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const claims = { iss: env.GOOGLE_SA_EMAIL, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 };
  const input = `${b64urlEncode(JSON.stringify(header))}.${b64urlEncode(JSON.stringify(claims))}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(env.GOOGLE_SA_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, utf8(input));
  return `${input}.${b64urlEncode(sig)}`;
}

/** Quote nama tab untuk A1 notation: 'M_E2027_01'!A1:Z */
export const a1 = (tab, range = '') => `'${String(tab).replace(/'/g, "''")}'${range ? '!' + range : ''}`;

export function createDb(env, { fetchFn = fetch, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => Date.now() } = {}) {
  if (!env.SHEET_ID) throw new SheetsError(500, 'SHEET_ID belum ditetapkan');
  if (!env.GOOGLE_SA_EMAIL || !env.GOOGLE_SA_PRIVATE_KEY) throw new SheetsError(500, 'Kunci service account belum ditetapkan');

  async function getToken() {
    if (memToken && memToken.exp - 300_000 > now()) return memToken.token;
    if (env.CACHE) {
      const c = await env.CACHE.get('sa-token', 'json');
      if (c && c.exp - 300_000 > now()) {
        memToken = c;
        return c.token;
      }
    }
    const jwt = await signServiceJwt(env, Math.floor(now() / 1000));
    const res = await fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
    });
    if (!res.ok) throw new SheetsError(res.status, `Gagal dapat token service account (${res.status})`);
    const d = await res.json();
    memToken = { token: d.access_token, exp: now() + d.expires_in * 1000 };
    if (env.CACHE) await env.CACHE.put('sa-token', JSON.stringify(memToken), { expirationTtl: Math.max(60, d.expires_in - 600) });
    return memToken.token;
  }

  async function call(method, url, body) {
    let lastStatus = 0;
    for (let i = 0; i < MAX_TRIES; i++) {
      const token = await getToken();
      const res = await fetchFn(url, {
        method,
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (res.ok) return res.json();
      lastStatus = res.status;
      if (res.status === 401) memToken = null; // token luput, minta semula
      if (RETRY_STATUS.has(res.status) && i < MAX_TRIES - 1) {
        const ra = Number(res.headers.get('Retry-After'));
        await sleep(ra > 0 ? ra * 1000 : 500 * 2 ** i + Math.random() * 250);
        continue;
      }
      let msg = '';
      try {
        msg = (await res.json())?.error?.message || '';
      } catch {}
      throw new SheetsError(res.status, `Sheets API ${res.status}: ${msg}`.trim());
    }
    throw new SheetsError(lastStatus, `Sheets API gagal selepas ${MAX_TRIES} percubaan`);
  }

  const base = `${SHEETS}/${encodeURIComponent(env.SHEET_ID)}`;

  return {
    /** Senarai tab: [{sheetId, title, rowCount, columnCount}] */
    async listSheets() {
      const d = await call('GET', `${base}?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))`);
      return (d.sheets || []).map((s) => ({
        sheetId: s.properties.sheetId,
        title: s.properties.title,
        rowCount: s.properties.gridProperties?.rowCount,
        columnCount: s.properties.gridProperties?.columnCount,
      }));
    },
    /** Baca banyak range sekali gus. Pulang array of rows[][] ikut turutan. */
    async batchGet(ranges) {
      const q = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
      const d = await call('GET', `${base}/values:batchGet?${q}&majorDimension=ROWS`);
      return (d.valueRanges || []).map((v) => v.values || []);
    },
    async getValues(range) {
      return (await this.batchGet([range]))[0];
    },
    /** Tambah baris di hujung tab. */
    async append(tab, rows) {
      if (!rows.length) return;
      await call('POST', `${base}/values/${encodeURIComponent(a1(tab, 'A1'))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values: rows });
    },
    /** data: [{range, values}] */
    async batchUpdateValues(data) {
      if (!data.length) return;
      await call('POST', `${base}/values:batchUpdate`, { valueInputOption: 'RAW', data });
    },
    /** Kosongkan range (nilai sahaja). */
    async clear(ranges) {
      if (!ranges.length) return;
      await call('POST', `${base}/values:batchClear`, { ranges });
    },
    /**
     * Pastikan tab cukup baris sebelum menulis (grid asal 1,000 baris; tulis ke luar grid ditolak Sheets).
     * need: { NAMA_TAB: bilanganBarisDiperlukan }
     */
    async ensureRows(need) {
      const sheets = await this.listSheets();
      const reqs = [];
      for (const [tab, min] of Object.entries(need)) {
        const s = sheets.find((x) => x.title === tab);
        if (!s) throw new SheetsError(404, `Tab ${tab} tiada`);
        if (s.rowCount < min) reqs.push({ appendDimension: { sheetId: s.sheetId, dimension: 'ROWS', length: min - s.rowCount + 500 } });
      }
      await this.batchUpdate(reqs);
    },
    /** Request struktur (addSheet, repeatCell, ...) */
    async batchUpdate(requests) {
      if (!requests.length) return;
      await call('POST', `${base}:batchUpdate`, { requests });
    },
  };
}
