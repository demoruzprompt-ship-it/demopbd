// Mock ringkas Google Sheets + OAuth token endpoint, dalam memori.
import { b64urlEncode } from '../src/util.js';

export async function makeServiceKey() {
  const kp = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey));
  let bin = '';
  for (const b of der) bin += String.fromCharCode(b);
  const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(bin).replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`;
  return { pem, kp };
}

export function createMockSheets() {
  const tabs = new Map(); // title -> { sheetId, rows: [][], frozen, textCols:Set }
  const stats = { tokenCalls: 0, apiCalls: 0, fail429: 0 };
  let nextDefault = 0;
  tabs.set('Sheet1', { sheetId: nextDefault++, rows: [], frozen: 0, textCols: new Set() });

  const colIdx = (a) => [...a].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const parseRange = (r) => {
    const m = r.match(/^'((?:[^']|'')+)'(?:!([A-Z]+)(\d+)?(?::([A-Z]+)(\d+)?)?)?$/);
    return { tab: m[1].replace(/''/g, "'"), col: m[2] ? colIdx(m[2]) : 0, row: m[3] ? Number(m[3]) - 1 : 0 };
  };
  const byId = (id) => [...tabs.values()].find((t) => t.sheetId === id);
  const ok = (data) => new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const err = (status, message) => new Response(JSON.stringify({ error: { message } }), { status });

  async function fetchFn(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.hostname === 'oauth2.googleapis.com') {
      stats.tokenCalls++;
      return ok({ access_token: 'tok' + stats.tokenCalls, expires_in: 3600 });
    }
    stats.apiCalls++;
    if (stats.fail429 > 0) {
      stats.fail429--;
      return new Response('{}', { status: 429, headers: { 'Retry-After': '0' } });
    }
    const path = decodeURIComponent(url.pathname.replace('/v4/spreadsheets/', ''));
    const body = init.body ? JSON.parse(init.body) : null;
    if (init.method === 'GET' && !path.includes('/values')) {
      return ok({ sheets: [...tabs].map(([title, t]) => ({ properties: { sheetId: t.sheetId, title, gridProperties: { rowCount: 1000, columnCount: 26 } } })) });
    }
    if (path.endsWith('/values:batchGet')) {
      return ok({
        valueRanges: url.searchParams.getAll('ranges').map((r) => {
          const { tab } = parseRange(r);
          if (!tabs.has(tab)) return null;
          return { values: tabs.get(tab).rows.map((row) => row.map((c) => String(c ?? ''))) };
        }).map((v, i) => v || { values: [] }),
        _missing: url.searchParams.getAll('ranges').some((r) => !tabs.has(parseRange(r).tab)),
      });
    }
    if (path.includes('/values/') && path.endsWith(':append')) {
      const { tab } = parseRange(path.split('/values/')[1].replace(/:append$/, ''));
      tabs.get(tab).rows.push(...body.values);
      return ok({});
    }
    if (path.endsWith('/values:batchUpdate')) {
      for (const d of body.data) {
        const { tab, col, row } = parseRange(d.range);
        const t = tabs.get(tab);
        d.values.forEach((vals, i) => {
          const r = (t.rows[row + i] ||= []);
          vals.forEach((v, j) => (r[col + j] = v));
        });
      }
      return ok({});
    }
    if (path.endsWith(':batchUpdate')) {
      for (const rq of body.requests) {
        if (rq.addSheet) {
          const p = rq.addSheet.properties;
          if (tabs.has(p.title)) return err(400, 'sudah wujud');
          tabs.set(p.title, { sheetId: p.sheetId, rows: [], frozen: p.gridProperties?.frozenRowCount || 0, textCols: new Set() });
        } else if (rq.updateSheetProperties) {
          byId(rq.updateSheetProperties.properties.sheetId).frozen = rq.updateSheetProperties.properties.gridProperties.frozenRowCount;
        } else if (rq.repeatCell?.cell.userEnteredFormat.numberFormat) {
          byId(rq.repeatCell.range.sheetId).textCols.add(rq.repeatCell.range.startColumnIndex);
        } else if (rq.deleteSheet) {
          for (const [k, t] of tabs) if (t.sheetId === rq.deleteSheet.sheetId) tabs.delete(k);
        }
      }
      return ok({});
    }
    return err(404, 'tak dikenali ' + path);
  }
  return { fetchFn, tabs, stats };
}
