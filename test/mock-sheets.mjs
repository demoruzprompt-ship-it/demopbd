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
  tabs.set('Sheet1', { sheetId: nextDefault++, rows: [], frozen: 0, textCols: new Set(), rowCount: 1000 });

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
      return ok({ sheets: [...tabs].map(([title, t]) => ({ properties: { sheetId: t.sheetId, title, gridProperties: { rowCount: t.rowCount ?? 1000, columnCount: 26 } } })) });
    }
    if (path.endsWith('/values:batchGet')) {
      const slice = (r) => {
        const { tab } = parseRange(r);
        if (!tabs.has(tab)) return { missing: true };
        const m = r.match(/!([A-Z]+)(\d*)(?::([A-Z]+)(\d*))?$/);
        const c1 = m ? colIdx(m[1]) : 0;
        const c2 = m && m[3] ? colIdx(m[3]) : 25;
        const r1 = m && m[2] ? Number(m[2]) - 1 : 0;
        const r2 = m && m[4] ? Number(m[4]) : undefined;
        let rows = tabs.get(tab).rows.slice(r1, r2).map((row) => (row || []).slice(c1, c2 + 1).map((c) => String(c ?? '')));
        while (rows.length && rows.at(-1).every((c) => c === '')) rows.pop(); // Sheets buang baris kosong di hujung
        return { values: rows };
      };
      const list = url.searchParams.getAll('ranges').map(slice);
      if (list.some((x) => x.missing)) return err(400, 'Unable to parse range');
      return ok({ valueRanges: list });
    }
    if (path.endsWith('/values:batchClear')) {
      for (const r of body.ranges) {
        const { tab } = parseRange(r);
        const m = r.match(/!([A-Z]+)(\d+):([A-Z]+)(\d+)$/);
        for (let i = Number(m[2]) - 1; i < Number(m[4]); i++) if (tabs.get(tab).rows[i]) tabs.get(tab).rows[i] = [];
      }
      return ok({});
    }
    if (path.includes('/values/') && path.endsWith(':append')) {
      const { tab } = parseRange(path.split('/values/')[1].replace(/:append$/, ''));
      const t = tabs.get(tab);
      let n = t.rows.length;
      while (n > 0 && (t.rows[n - 1] || []).every((c) => c === '' || c == null)) n--; // append bermula selepas data terakhir
      t.rows.length = n;
      t.rows.push(...body.values);
      if (t.rows.length > t.rowCount) t.rowCount = t.rows.length;
      return ok({});
    }
    if (path.endsWith('/values:batchUpdate')) {
      let limit = false;
      for (const d of body.data) {
        const { tab, col, row } = parseRange(d.range);
        const t = tabs.get(tab);
        if (row + d.values.length > t.rowCount) { limit = true; continue; }
        d.values.forEach((vals, i) => {
          const r = (t.rows[row + i] ||= []);
          vals.forEach((v, j) => (r[col + j] = v));
        });
      }
      if (limit) return err(400, 'Range exceeds grid limits');
      return ok({});
    }
    if (path.endsWith(':batchUpdate')) {
      for (const rq of body.requests) {
        if (rq.addSheet) {
          const p = rq.addSheet.properties;
          if (tabs.has(p.title)) return err(400, 'sudah wujud');
          tabs.set(p.title, { sheetId: p.sheetId, rows: [], frozen: p.gridProperties?.frozenRowCount || 0, textCols: new Set(), rowCount: p.gridProperties?.rowCount ?? 1000 });
        } else if (rq.updateSheetProperties) {
          byId(rq.updateSheetProperties.properties.sheetId).frozen = rq.updateSheetProperties.properties.gridProperties.frozenRowCount;
        } else if (rq.repeatCell?.cell.userEnteredFormat.numberFormat) {
          byId(rq.repeatCell.range.sheetId).textCols.add(rq.repeatCell.range.startColumnIndex);
        } else if (rq.appendDimension) {
          byId(rq.appendDimension.sheetId).rowCount += rq.appendDimension.length;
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
