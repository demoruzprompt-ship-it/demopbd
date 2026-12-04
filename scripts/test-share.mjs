// Ujian 0.1: adakah service account boleh baca DAN tulis pada Sheet (terutama Sheet dalam akaun moe-dl)?
// Guna:  node scripts/test-share.mjs <fail-kunci-service-account.json> <SHEET_ID>
// Skrip ini cipta tab "_UJIAN_SAPS" kemudian padam semula. Tiada data lain disentuh.
import { readFileSync } from 'node:fs';
import { createDb } from '../src/db.js';

const [keyFile, sheetId] = process.argv.slice(2);
if (!keyFile || !sheetId) {
  console.error('Guna: node scripts/test-share.mjs <kunci.json> <SHEET_ID>');
  process.exit(2);
}
const key = JSON.parse(readFileSync(keyFile, 'utf8'));
const db = createDb({ SHEET_ID: sheetId, GOOGLE_SA_EMAIL: key.client_email, GOOGLE_SA_PRIVATE_KEY: key.private_key });

try {
  const sheets = await db.listSheets();
  console.log(`BACA   : OK (${sheets.length} tab)`);
  const id = Math.max(0, ...sheets.map((s) => s.sheetId)) + 1;
  await db.batchUpdate([{ addSheet: { properties: { sheetId: id, title: '_UJIAN_SAPS' } } }]);
  console.log('TULIS  : OK (tab ujian dicipta)');
  await db.batchUpdate([{ deleteSheet: { sheetId: id } }]);
  console.log('PADAM  : OK (tab ujian dibuang)');
  console.log('\nLULUS. Service account boleh akses Sheet ini. Teruskan ke 0.3.');
} catch (e) {
  console.error(`\nGAGAL: ${e.message}`);
  if (e.status === 403) console.error('Petunjuk: Sheet belum dishare sebagai Editor kepada email service account, atau moe-dl sekat share ke luar domain. Jika disekat, berhenti dan putuskan pilihan TRD seksyen 12 (Sheet dalam akaun lain, atau tukar ke D1).');
  if (e.status === 404) console.error('Petunjuk: SHEET_ID salah, atau Sheet tak dishare.');
  process.exit(1);
}
