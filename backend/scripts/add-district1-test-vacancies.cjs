// Scoped, additive production fixtures. Default preflight is read-only.
const { execFileSync } = require('node:child_process');
const { randomInt } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const project = 'd4754640-1829-401d-96d9-a68a5804d874';
const environment = 'c714b89d-d0e5-4772-9ede-27761a7a1a18';
const prefix = 'TEST-D201-D1-20261006-';
const cyclePrefix = '[TEST D201 D1 20261006]';
const schools = ['Matulas Elementary School', 'Morales Elementary School', 'Salkan Elementary School', 'Koronadal Central Elementary School 1'];
const titles = ['Teacher II', 'Teacher III', 'Teacher IV', 'Teacher V', 'Teacher VI', 'Teacher VII',
  'Master Teacher I', 'Master Teacher II', 'Master Teacher III', 'Master Teacher IV', 'Master Teacher V'];
const apply = process.argv.includes('--apply');
let prisma, importedPrisma;
function shuffle(rows) {
  for (let i = rows.length - 1; i > 0; i--) { const j = randomInt(i + 1); [rows[i], rows[j]] = [rows[j], rows[i]]; }
  return rows;
}
async function verify() {
  const items = await prisma.plantillaItem.findMany({ where: { itemNumber: { startsWith: prefix } }, include: { occupiedByPersonnel: { select: { id: true } } } });
  const cycles = await prisma.promotionCycle.findMany({ where: { name: { startsWith: cyclePrefix } } });
  const byNumber = new Map(items.map(i => [i.itemNumber, i]));
  const natural = cycles.filter(c => c.type === 'NATURAL_VACANCY');
  const ecp = cycles.filter(c => c.type === 'ECP');
  const linked = cycles.map(c => c.rulesConfigurationJson?.plantillaItemNumber);
  if (items.length !== 30 || cycles.length !== 10 || natural.length !== 5 || ecp.length !== 5
    || new Set(linked).size !== 10 || items.some(i => i.occupiedByPersonnel)
    || cycles.some(c => c.status !== 'ACTIVE' || !byNumber.has(c.rulesConfigurationJson?.plantillaItemNumber)))
    throw new Error('Fixture verification failed; do not rerun blindly.');
  // Mirrors the registry's position/school matching: no extra fixture items appear open.
  const open = items.filter(i => cycles.some(c => {
    const r = c.rulesConfigurationJson;
    return r.plantillaItemNumber === i.itemNumber || (r.targetPosition === i.positionTitle && r.school === i.department);
  }));
  if (open.length !== 10) throw new Error('Unexpected extra items open for ranking.');
  console.log(JSON.stringify({ verified: { plantillaItems: items.length, vacantItems: items.length,
    openItems: open.length, naturalVacancy: natural.length, ecp: ecp.length,
    unopenedItems: items.length - open.length }, positions: Object.fromEntries(titles.map(title => [title, items.filter(i => i.positionTitle === title).length])),
    cycles: cycles.map(c => ({ id: c.id, type: c.type, position: c.rulesConfigurationJson.targetPosition,
      school: c.rulesConfigurationJson.school, item: c.rulesConfigurationJson.plantillaItemNumber, closes: c.endDate })) }, null, 2));
}
async function main() {
  const cli = process.env.RAILWAY_CLI_JS;
  if (!cli || !fs.existsSync(cli)) throw new Error('Installed Railway CLI entry point is required.');
  const env = JSON.parse(execFileSync(process.execPath, [cli, 'variable', 'list', '--project', project,
    '--environment', environment, '--service', 'DEPED', '--json'],
  { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }));
  if (env.RAILWAY_PROJECT_ID !== project || env.RAILWAY_ENVIRONMENT_ID !== environment
    || env.RAILWAY_ENVIRONMENT_NAME !== 'production') throw new Error('Unexpected production target.');
  const url = new URL(env.DIRECT_URL || env.DATABASE_URL), configured = new URL(env.DATABASE_URL);
  if (url.hostname !== 'aws-0-ap-southeast-1.pooler.supabase.com' || url.hostname !== configured.hostname
    || url.username !== configured.username || url.password !== configured.password || url.pathname !== configured.pathname)
    throw new Error('Unexpected database target.');
  process.env.DATABASE_URL = url.toString(); process.env.DIRECT_URL = url.toString();
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const existingFixtures = await prisma.plantillaItem.count({ where: { itemNumber: { startsWith: prefix } } });
  const existingCycles = await prisma.promotionCycle.count({ where: { name: { startsWith: cyclePrefix } } });
  if (existingFixtures || existingCycles) { await verify(); console.log('Existing fixture verified; no writes.'); return; }
  const originalItems = await prisma.plantillaItem.findMany({ include: { occupiedByPersonnel: { select: { id: true } } } });
  const priorCycles = await prisma.promotionCycle.findMany({ where: { status: { in: ['ACTIVE', 'PLANNING'] } } });
  const actor = await prisma.user.findFirst({ where: { accountStatus: 'ACTIVE', role: { name: 'SYSTEM_ADMIN' } }, select: { id: true } });
  if (!actor) throw new Error('No system operator account available for explicit test-fixture audit.');
  const pairs = shuffle(schools.flatMap(school => titles.map(positionTitle => ({ school, positionTitle }))));
  // No duplicate school/position pairs: one announced item does not expose others through registry fallback matching.
  const selected = pairs.slice(0, 30);
  const items = selected.map((p, i) => ({ itemNumber: `${prefix}${String(i + 1).padStart(3, '0')}`,
    positionTitle: p.positionTitle, department: p.school, division: 'SDO Koronadal City - District 1' }));
  const candidates = shuffle(items.filter(i => i.department !== schools[3] && !originalItems.some(old =>
    old.department === i.department && (old.positionTitle.includes(i.positionTitle) || i.positionTitle.includes(old.positionTitle)))));
  if (candidates.length < 10) throw new Error('Not enough independent items to open without affecting existing positions.');
  const now = new Date();
  const endDate = new Date(now.getTime() + 30 * 86400000);
  const cycles = candidates.slice(0, 10).map((item, n) => {
    const type = n < 5 ? 'NATURAL_VACANCY' : 'ECP';
    return { name: `${cyclePrefix} ${type === 'ECP' ? 'ECP' : 'Natural Vacancy'}: ${item.positionTitle} (${item.itemNumber})`,
      type, status: 'ACTIVE', startDate: now, endDate, rulesConfigurationJson: {
        synthetic: true, fixtureBatch: prefix, track: 'TEACHING', targetPosition: item.positionTitle,
        plantillaItemNumber: item.itemNumber, plantillaItemNumbers: [item.itemNumber],
        district: 'District 1', school: item.department, openTo: 'DISTRICT', maxApplicants: 10, vacantPositions: 1 } };
  });
  console.log(JSON.stringify({ environment: 'production', addPlantillaItems: 30, addOpenCycles: 10,
    naturalVacancy: 5, ecp: 5, applicationWindowDays: 30, apply }, null, 2));
  if (!apply) return;
  process.env.ALLOW_REMOTE_DB_WRITE = url.hostname;
  require('./local-db-guard.cjs').assertSafeDatabaseWrite('add 30 synthetic teaching plantilla items and 10 linked test cycles');
  require('ts-node/register/transpile-only');
  const { getAutoSalaryGrade } = require('../src/utils/deped.util');
  importedPrisma = require('../src/config/prisma').default;
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(201, 20261006)`;
    if (await tx.plantillaItem.count({ where: { itemNumber: { startsWith: prefix } } })) throw new Error('Concurrent fixture detected.');
    for (const item of items) {
      const created = await tx.plantillaItem.create({ data: { ...item, salaryGrade: getAutoSalaryGrade(item.positionTitle) } });
      await tx.validationLog.create({ data: { userId: actor.id, entityType: 'PlantillaItem', entityId: created.id,
        action: 'TEST_PLANTILLA_CREATED', clientSource: 'scoped-test-fixture', detailsJson: { synthetic: true, fixtureBatch: prefix,
          note: 'Operator seed requested for testing, not an official authorized plantilla issuance.' } } });
    }
    for (const cycle of cycles) {
      const created = await tx.promotionCycle.create({ data: cycle });
      await tx.validationLog.create({ data: { userId: actor.id, entityType: 'PromotionCycle', entityId: created.id,
        action: 'TEST_PROMOTION_CYCLE_CREATED', clientSource: 'scoped-test-fixture', detailsJson: { synthetic: true, fixtureBatch: prefix,
          note: 'User-requested operator test fixture, not a claim that HR officially opened a cycle.' } } });
    }
  }, { timeout: 60000 });
  await verify();
  // Verify all pre-existing plantilla/cycle records and their occupancy were preserved.
  const after = await prisma.plantillaItem.findMany({ where: { id: { in: originalItems.map(i => i.id) } }, include: { occupiedByPersonnel: { select: { id: true } } } });
  const originals = new Map(originalItems.map(i => [i.id, i]));
  if (after.length !== originalItems.length || after.some(i => JSON.stringify(i) !== JSON.stringify(originals.get(i.id))))
    throw new Error('Existing plantilla preservation check failed.');
  const afterCycles = await prisma.promotionCycle.findMany({ where: { id: { in: priorCycles.map(c => c.id) } } });
  const originalsCycles = new Map(priorCycles.map(c => [c.id, c]));
  if (afterCycles.length !== priorCycles.length || afterCycles.some(c => JSON.stringify(c) !== JSON.stringify(originalsCycles.get(c.id))))
    throw new Error('Existing cycle preservation check failed.');
  console.log('Pre-existing plantilla records, occupants, and open cycles unchanged. No emails sent.');
}
main().catch(e => { console.error(e.code ? `Failed (${e.code}); credentials withheld.`
  : String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted]').slice(0, 350)); process.exitCode = 1;
}).finally(async () => { await prisma?.$disconnect(); await importedPrisma?.$disconnect(); });
