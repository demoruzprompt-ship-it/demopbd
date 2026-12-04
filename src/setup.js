// setupSystem(): cipta tab + seed. Idempotent, boleh disambung jika terhenti (BSD seksyen 6).
import { TABS, TEXT_COLUMNS, buildSeeds } from './schema.js';
import { a1 } from './db.js';

const WIDE = 'A1:Z';
const norm = (v) => String(v ?? '').trim();
const keyOf = (row, idx) => idx.map((i) => norm(row[i]).toLowerCase()).join('|');

export async function setupSystem(db, env, { now = new Date() } = {}) {
  const nowIso = now.toISOString();
  const report = { tab_dibuat: [], tab_sedia_ada: [], seed_ditambah: {}, amaran: [], setup_selesai: false };
  const names = Object.keys(TABS);

  // 1. Cipta tab yang belum ada; bekukan header, bold, dan format teks untuk no_kp
  const sheets = await db.listSheets();
  const byTitle = new Map(sheets.map((s) => [s.title, s]));
  let nextId = Math.max(0, ...sheets.map((s) => s.sheetId)) + 1;
  const requests = [];
  for (const name of names) {
    let sheet = byTitle.get(name);
    if (!sheet) {
      sheet = { sheetId: nextId++, title: name };
      requests.push({
        addSheet: {
          properties: {
            sheetId: sheet.sheetId,
            title: name,
            gridProperties: { rowCount: 1000, columnCount: Math.max(10, TABS[name].length), frozenRowCount: 1 },
          },
        },
      });
      report.tab_dibuat.push(name);
    } else {
      requests.push({
        updateSheetProperties: { properties: { sheetId: sheet.sheetId, gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' },
      });
      report.tab_sedia_ada.push(name);
    }
    requests.push({
      repeatCell: {
        range: { sheetId: sheet.sheetId, startRowIndex: 0, endRowIndex: 1 },
        cell: { userEnteredFormat: { textFormat: { bold: true } } },
        fields: 'userEnteredFormat.textFormat.bold',
      },
    });
    for (const col of TEXT_COLUMNS[name] || []) {
      requests.push({
        repeatCell: {
          range: { sheetId: sheet.sheetId, startColumnIndex: col, endColumnIndex: col + 1 },
          cell: { userEnteredFormat: { numberFormat: { type: 'TEXT' } } },
          fields: 'userEnteredFormat.numberFormat',
        },
      });
    }
  }
  await db.batchUpdate(requests);

  // 2. Baca keadaan semasa semua tab sekali gus
  const current = await db.batchGet(names.map((n) => a1(n, WIDE)));
  const state = new Map(names.map((n, i) => [n, current[i]]));

  // 3. Header + seed (hanya baris yang belum wujud)
  const seeds = buildSeeds({ adminEmail: env.ADMIN_EMAIL, tahun: now.getFullYear(), nowIso });
  const updates = [];
  const blocked = new Set();
  for (const name of names) {
    const headers = TABS[name];
    const rows = state.get(name);
    const first = rows[0] || [];
    const hasHeader = first.some((c) => norm(c) !== '');
    if (!hasHeader) {
      updates.push({ range: a1(name, 'A1'), values: [headers] });
    } else if (headers.some((h, i) => norm(first[i]) !== h)) {
      report.amaran.push(`Tab ${name}: header tak sepadan dengan skema. Tab ini dilangkau, semak secara manual.`);
      blocked.add(name);
      continue;
    }
    const seed = seeds[name];
    if (!seed) continue;
    const existing = new Set(rows.slice(1).map((r) => keyOf(r, seed.key)));
    const fresh = seed.rows.filter((r) => !existing.has(keyOf(r, seed.key)));
    if (fresh.length) {
      const startRow = Math.max(rows.length, 1) + 1;
      updates.push({ range: a1(name, `A${startRow}`), values: fresh });
      report.seed_ditambah[name] = fresh.length;
    }
  }
  await db.batchUpdateValues(updates);

  // 4. Langkah akhir: tanda setup_selesai + log. Jika tab META bermasalah, jangan tanda siap.
  if (blocked.size === 0) {
    const metaRows = state.get('META');
    const seededMeta = report.seed_ditambah.META || 0;
    const idx = metaRows.findIndex((r, i) => i > 0 && norm(r[0]) === 'setup_selesai');
    const logRows = state.get('LOG');
    const final = [{ range: a1('LOG', `A${Math.max(logRows.length, 1) + 1}`), values: [[nowIso, env.ADMIN_EMAIL.toLowerCase(), 'SETUP', '', `Setup dijalankan: ${report.tab_dibuat.length} tab baharu`]] }];
    if (idx === -1) final.push({ range: a1('META', `A${Math.max(metaRows.length, 1) + seededMeta + 1}`), values: [['setup_selesai', 'YA']] });
    else if (norm(metaRows[idx][1]) !== 'YA') final.push({ range: a1('META', `B${idx + 1}`), values: [['YA']] });
    await db.batchUpdateValues(final);
    report.setup_selesai = true;
  }
  return report;
}

export async function isSetupDone(db) {
  let rows;
  try {
    rows = await db.getValues(a1('META', WIDE));
  } catch (e) {
    if (e.status === 400) return false; // tab META belum wujud
    throw e;
  }
  return rows.some((r) => norm(r[0]) === 'setup_selesai' && norm(r[1]) === 'YA');
}
