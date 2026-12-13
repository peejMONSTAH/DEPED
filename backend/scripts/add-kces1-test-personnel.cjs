// Scoped, additive production test fixture. Default is a read-only preflight.
// No emails, real plantilla occupancy, or changes to existing users.
const { execFileSync } = require('node:child_process');
const { randomInt, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

const project = 'd4754640-1829-401d-96d9-a68a5804d874';
const environment = 'c714b89d-d0e5-4772-9ede-27761a7a1a18';
const school = 'Koronadal Central Elementary School 1';
const district = 'District 1';
const emails = [1, 2].map(n => `d201-test.kces1.teacher${n}.20261006@example.invalid`);
const credentialPath = path.resolve(__dirname, '../.env.kces1-test-credentials.json');
const apply = process.argv.includes('--apply');
const cli = process.env.RAILWAY_CLI_JS;
if (!cli || !fs.existsSync(cli)) throw new Error('Set RAILWAY_CLI_JS to the installed Railway CLI entry point.');
function variables(service) {
  return JSON.parse(execFileSync(process.execPath, [cli, 'variable', 'list', '--project', project,
    '--environment', environment, '--service', service, '--json'],
  { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }));
}

let prisma;
let importedPrisma;
async function main() {
  const backend = variables('DEPED');
  if (backend.RAILWAY_PROJECT_ID !== project || backend.RAILWAY_ENVIRONMENT_ID !== environment
    || backend.RAILWAY_ENVIRONMENT_NAME !== 'production') throw new Error('Unexpected production project/environment.');
  const configuredUrl = new URL(backend.DATABASE_URL);
  const publicUrl = new URL(backend.DIRECT_URL || backend.DATABASE_URL);
  if (publicUrl.hostname !== 'aws-0-ap-southeast-1.pooler.supabase.com'
    || publicUrl.hostname !== configuredUrl.hostname || publicUrl.pathname !== configuredUrl.pathname
    || publicUrl.username !== configuredUrl.username || publicUrl.password !== configuredUrl.password)
    throw new Error('Unexpected backend-configured database or mismatched direct connection.');
  process.env.DATABASE_URL = publicUrl.toString();
  process.env.DIRECT_URL = publicUrl.toString();
  prisma = new PrismaClient({ datasources: { db: { url: publicUrl.toString() } } });
  const [officers, role, existing] = await Promise.all([
    prisma.user.findMany({ where: { accountStatus: 'ACTIVE', role: { name: 'AO_II' },
      personnel: { school, district, status: 'ACTIVE' } }, select: { id: true } }),
    prisma.role.findUnique({ where: { name: 'TEACHING_PERSONNEL' } }),
    prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true,
      deviceVerification: true, accountStatus: true, role: { select: { name: true } },
      personnel: { select: { school: true, district: true, designation: true, employeeId: true } } } }),
  ]);
  if (officers.length !== 1) throw new Error(`Expected exactly one active school AO; found ${officers.length}. No writes performed.`);
  if (!role) throw new Error('Teaching role not present.');
  console.log(JSON.stringify({ project: 'Digital-201', environment: 'production', databaseHost: publicUrl.hostname,
    school, district, existingAOId: officers[0].id, existingFixtureCount: existing.length,
    schoolTeachingCount: await prisma.personnel.count({ where: { school, district, user: { role: { name: 'TEACHING_PERSONNEL' } } } }),
    requestedNewAccounts: 2, apply }, null, 2));
  if (existing.length) {
    if (existing.length !== 2 || existing.some(u => u.role.name !== 'TEACHING_PERSONNEL'
      || u.personnel?.school !== school || u.personnel?.district !== district || u.deviceVerification
      || u.accountStatus !== 'ACTIVE')) throw new Error('Fixture collision or incomplete prior run; refusing to overwrite.');
    console.log('Both test accounts already exist; no writes performed.');
    return;
  }
  if (!apply) return;
  process.env.ALLOW_REMOTE_DB_WRITE = publicUrl.hostname;
  require('./local-db-guard.cjs').assertSafeDatabaseWrite('add exactly two KCES1 synthetic teaching accounts');
  if (fs.existsSync(credentialPath)) throw new Error('Credential file already exists; refusing to overwrite.');
  require('ts-node/register/transpile-only');
  const { initializePersonnelDocuments } = require('../src/controllers/personnel-documents.controller');
  importedPrisma = require('../src/config/prisma').default;
  const ranks = ['II', 'III', 'IV', 'V', 'VI', 'VII'];
  const first = randomInt(ranks.length);
  const second = (first + randomInt(1, ranks.length)) % ranks.length;
  const records = await Promise.all(emails.map(async (email, i) => {
    const password = `${randomBytes(20).toString('base64url')}aA1!`;
    return { email, password, passwordHash: await argon2.hash(password),
      employeeId: `TEST-KCES1-20261006-0${i + 1}`, firstName: `Demo Teacher ${i + 1}`, lastName: 'Test Only',
      designation: `Teacher ${ranks[i === 0 ? first : second]}` };
  }));
  // Save generated credentials privately before the transaction, never to stdout.
  fs.writeFileSync(credentialPath, JSON.stringify({ warning: 'Synthetic production test accounts only. Remove/disable after testing.',
    school, district, accounts: records.map(({ passwordHash, ...row }) => row) }, null, 2), { flag: 'wx', mode: 0o600 });
  await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(201, 20261006)`;
    const activeOfficers = await tx.user.count({ where: { accountStatus: 'ACTIVE', role: { name: 'AO_II' }, personnel: { school, district, status: 'ACTIVE' } } });
    if (activeOfficers !== 1) throw new Error('AO assignment changed; aborted.');
    for (const row of records) {
      const user = await tx.user.create({ data: { email: row.email, passwordHash: row.passwordHash, roleId: role.id,
        accountStatus: 'ACTIVE', deviceVerification: false, mustChangePassword: false,
        personnel: { create: { employeeId: row.employeeId, firstName: row.firstName, lastName: row.lastName,
          designation: row.designation, school, district, status: 'ACTIVE', profileComplete: false } } },
        select: { id: true, personnel: { select: { id: true } } } });
      await initializePersonnelDocuments(user.personnel.id, 'TEACHING_PERSONNEL', tx);
      await tx.validationLog.create({ data: { userId: user.id, entityType: 'User', entityId: user.id,
        action: 'TEST_ACCOUNT_CREATED', clientSource: 'scoped-test-fixture', detailsJson: {
          source: 'USER_REQUESTED_PRODUCTION_TEST_FIXTURE', synthetic: true, school, district,
          deviceVerification: false, existingAOId: officers[0].id, realPlantillaAssigned: false,
          note: 'Created by operator script, not a self-service user action; no consent or appointment asserted.' } } });
    }
  }, { timeout: 30000 });
  const verified = await prisma.user.findMany({ where: { email: { in: emails } }, select: {
    id: true, accountStatus: true, deviceVerification: true, role: { select: { name: true } },
    personnel: { select: { employeeId: true, school: true, district: true, designation: true,
      files: { select: { documentTypeId: true } } } } } });
  console.log(JSON.stringify({ createdAndVerified: verified, credentialsFile: credentialPath }, null, 2));
}
main().catch(error => {
  // Prisma/CLI exceptions may embed credentials: report a sanitized diagnosis only.
  console.error(error.code ? `Failed (${error.code}); no credentials printed.`
    : String(error.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL redacted]').slice(0, 400));
  process.exitCode = 1;
}).finally(async () => { await prisma?.$disconnect(); await importedPrisma?.$disconnect(); });
