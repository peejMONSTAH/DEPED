// Explicitly scoped synthetic fixture; read-only unless --apply is supplied.
const { execFileSync } = require('node:child_process');
const { randomInt, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const project = 'd4754640-1829-401d-96d9-a68a5804d874';
const environment = 'c714b89d-d0e5-4772-9ede-27761a7a1a18';
const district = 'District 1';
const stations = [
  { slug: 'matulas', school: 'Matulas Elementary School' },
  { slug: 'morales', school: 'Morales Elementary School' },
  { slug: 'salkan', school: 'Salkan Elementary School' },
];
const credentialPath = path.resolve(__dirname, '../.env.district1-other-test-credentials.json');
const apply = process.argv.includes('--apply');
const cli = process.env.RAILWAY_CLI_JS;
let prisma;
let importedPrisma;
const fixtureEmail = (slug, n) => `d201-test.${slug}.${n === 0 ? 'ao' : `teacher${n}`}.20261006@example.invalid`;
async function main() {
  if (!cli || !fs.existsSync(cli)) throw new Error('Installed Railway CLI entry point is required.');
  const backend = JSON.parse(execFileSync(process.execPath, [cli, 'variable', 'list', '--project', project,
    '--environment', environment, '--service', 'DEPED', '--json'],
  { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }));
  if (backend.RAILWAY_PROJECT_ID !== project || backend.RAILWAY_ENVIRONMENT_ID !== environment
    || backend.RAILWAY_ENVIRONMENT_NAME !== 'production') throw new Error('Unexpected production target.');
  const configured = new URL(backend.DATABASE_URL);
  const direct = new URL(backend.DIRECT_URL || backend.DATABASE_URL);
  if (direct.hostname !== 'aws-0-ap-southeast-1.pooler.supabase.com' || direct.hostname !== configured.hostname
    || direct.pathname !== configured.pathname || direct.username !== configured.username || direct.password !== configured.password)
    throw new Error('Unexpected backend database or mismatched direct connection.');
  process.env.DATABASE_URL = direct.toString();
  process.env.DIRECT_URL = direct.toString();
  prisma = new PrismaClient({ datasources: { db: { url: direct.toString() } } });
  const emails = stations.flatMap(s => [0, 1, 2, 3].map(n => fixtureEmail(s.slug, n)));
  const existing = await prisma.user.findMany({ where: { email: { in: emails } }, select: {
    email: true, accountStatus: true, deviceVerification: true, role: { select: { name: true } },
    personnel: { select: { school: true, district: true } } } });
  if (existing.length) {
    if (existing.length !== 12 || existing.some(u => {
      const station = stations.find(s => [0, 1, 2, 3].some(n => fixtureEmail(s.slug, n) === u.email));
      return !station || u.personnel?.school !== station.school || u.personnel?.district !== district
        || u.accountStatus !== 'ACTIVE' || u.deviceVerification
        || u.role.name !== (u.email === fixtureEmail(station.slug, 0) ? 'AO_II' : 'TEACHING_PERSONNEL');
    })) throw new Error('Fixture collision or incomplete prior run; refusing to overwrite.');
    console.log('All 12 fixture accounts already exist; no writes performed.');
    return;
  }
  const roles = await prisma.role.findMany({ where: { name: { in: ['AO_II', 'TEACHING_PERSONNEL'] } } });
  if (roles.length !== 2) throw new Error('Required roles are missing.');
  const roleIds = new Map(roles.map(r => [r.name, r.id]));
  const plan = [];
  for (const station of stations) {
    const officerCount = await prisma.user.count({ where: { role: { name: 'AO_II' }, personnel: { school: station.school } } });
    const teacherCount = await prisma.personnel.count({ where: { school: station.school, user: { role: { name: 'TEACHING_PERSONNEL' } } } });
    if (officerCount || teacherCount) throw new Error(`Existing accounts at ${station.school}; refusing to duplicate or replace them.`);
    plan.push({ school: station.school, existingAOs: officerCount, existingTeachers: teacherCount, addAOs: 1, addTeachers: 3 });
  }
  console.log(JSON.stringify({ project: 'Digital-201', environment: 'production', district, plan, apply }, null, 2));
  if (!apply) return;
  process.env.ALLOW_REMOTE_DB_WRITE = direct.hostname;
  require('./local-db-guard.cjs').assertSafeDatabaseWrite('add 3 school AOs and 9 synthetic teachers, excluding KCES1');
  if (fs.existsSync(credentialPath)) throw new Error('Credential file exists; refusing to overwrite.');
  require('ts-node/register/transpile-only');
  const { initializePersonnelDocuments } = require('../src/controllers/personnel-documents.controller');
  importedPrisma = require('../src/config/prisma').default;
  const records = [];
  for (const station of stations) {
    const ranks = ['II', 'III', 'IV', 'V', 'VI', 'VII'];
    for (let i = ranks.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [ranks[i], ranks[j]] = [ranks[j], ranks[i]];
    }
    for (let n = 0; n < 4; n++) {
      const password = `${randomBytes(20).toString('base64url')}aA1!`;
      records.push({ school: station.school, district, role: n === 0 ? 'AO_II' : 'TEACHING_PERSONNEL',
        email: fixtureEmail(station.slug, n), password, passwordHash: await argon2.hash(password),
        employeeId: `TEST-${station.slug.toUpperCase()}-20261006-${n === 0 ? 'AO' : `0${n}`}`,
        firstName: n === 0 ? `Demo AO ${station.slug}` : `Demo Teacher ${n} ${station.slug}`, lastName: 'Test Only',
        designation: n === 0 ? `Administrative Officer II - ${station.school} (${district})` : `Teacher ${ranks[n - 1]}` });
    }
  }
  // Generated credentials are stored locally in a Git-ignored artifact, never printed.
  fs.writeFileSync(credentialPath, JSON.stringify({ warning: 'Synthetic production test accounts. Disable after testing. No real appointment or privacy consent asserted.',
    accounts: records.map(({ passwordHash, ...row }) => row) }, null, 2), { flag: 'wx', mode: 0o600 });
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(201, 20261006)`;
    for (const station of stations) {
      const count = await tx.personnel.count({ where: { school: station.school, user: { role: { name: { in: ['AO_II', 'TEACHING_PERSONNEL'] } } } } });
      if (count) throw new Error('Station assignments changed; transaction aborted.');
    }
    for (const row of records) {
      const user = await tx.user.create({ data: { email: row.email, passwordHash: row.passwordHash,
        roleId: roleIds.get(row.role), accountStatus: 'ACTIVE', deviceVerification: false, mustChangePassword: false,
        personnel: { create: { employeeId: row.employeeId, firstName: row.firstName, lastName: row.lastName,
          designation: row.designation, school: row.school, district, status: 'ACTIVE', profileComplete: false } } },
        select: { id: true, personnel: { select: { id: true } } } });
      await initializePersonnelDocuments(user.personnel.id, row.role, tx);
      await tx.validationLog.create({ data: { userId: user.id, entityType: 'User', entityId: user.id,
        action: 'TEST_ACCOUNT_CREATED', clientSource: 'scoped-test-fixture', detailsJson: {
          source: 'USER_REQUESTED_PRODUCTION_TEST_FIXTURE', synthetic: true, school: row.school, district,
          role: row.role, deviceVerification: false, realPlantillaAssigned: false,
          note: 'Operator-created test fixture, not a self-service action; no consent or appointment asserted.' } } });
    }
  }, { timeout: 60000 });
  const verified = await prisma.user.findMany({ where: { email: { in: emails } }, select: {
    accountStatus: true, deviceVerification: true, role: { select: { name: true } },
    personnel: { select: { employeeId: true, school: true, district: true, designation: true, _count: { select: { files: true } } } } } });
  if (verified.length !== 12 || verified.some(u => u.accountStatus !== 'ACTIVE' || u.deviceVerification))
    throw new Error('Post-write verification requires attention; do not rerun blindly.');
  console.log(JSON.stringify({ createdAndVerified: verified, credentialsFile: credentialPath }, null, 2));
}
main().catch(error => {
  console.error(error.code ? `Failed (${error.code}); credentials withheld.`
    : String(error.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL redacted]').slice(0, 350));
  process.exitCode = 1;
}).finally(async () => { await prisma?.$disconnect(); await importedPrisma?.$disconnect(); });
