// Only the fourteen explicitly created synthetic test accounts. Never all users.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
let prisma;
async function main() {
  const password = process.env.TEST_ACCOUNT_PASSWORD;
  if (!password) throw new Error('TEST_ACCOUNT_PASSWORD is required.');
  const accounts = ['.env.kces1-test-credentials.json', '.env.district1-other-test-credentials.json']
    .flatMap(file => {
      const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'));
      return data.accounts.map(a => ({ ...a, school: a.school || data.school, role: a.role || 'TEACHING_PERSONNEL' }));
    });
  if (accounts.length !== 14 || new Set(accounts.map(a => a.email)).size !== 14
    || accounts.some(a => !a.email.startsWith('d201-test.') || !a.email.endsWith('.20261006@example.invalid')
      || !a.employeeId.startsWith('TEST-'))) throw new Error('Unexpected test-account inventory.');
  const env = JSON.parse(execFileSync(process.execPath, [process.env.RAILWAY_CLI_JS, 'variable', 'list',
    '--project', 'd4754640-1829-401d-96d9-a68a5804d874', '--environment', 'production', '--service', 'DEPED', '--json'],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }));
  if (env.RAILWAY_PROJECT_ID !== 'd4754640-1829-401d-96d9-a68a5804d874'
    || env.RAILWAY_ENVIRONMENT_ID !== 'c714b89d-d0e5-4772-9ede-27761a7a1a18'
    || env.RAILWAY_ENVIRONMENT_NAME !== 'production') throw new Error('Wrong production target.');
  const url = new URL(env.DIRECT_URL || env.DATABASE_URL);
  if (url.hostname !== 'aws-0-ap-southeast-1.pooler.supabase.com') throw new Error('Unexpected host.');
  process.env.DATABASE_URL = url.toString(); process.env.DIRECT_URL = url.toString();
  process.env.ALLOW_REMOTE_DB_WRITE = url.hostname;
  require('./local-db-guard.cjs').assertSafeDatabaseWrite('change passwords for 14 named synthetic test accounts');
  prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  const hashes = await Promise.all(accounts.map(() => argon2.hash(password)));
  const updated = await prisma.$transaction(async tx => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(201, 20261006)`;
    const rows = await tx.user.findMany({ where: { email: { in: accounts.map(a => a.email) } },
      include: { role: true, personnel: true } });
    if (rows.length !== 14 || rows.some(u => {
      const expected = accounts.find(a => a.email === u.email);
      return !expected || u.personnel?.employeeId !== expected.employeeId || u.personnel?.school !== expected.school
        || u.role.name !== expected.role || u.accountStatus !== 'ACTIVE' || u.deviceVerification;
    })) throw new Error('Account identity or verification settings changed; no passwords updated.');
    for (const user of rows) {
      const index = accounts.findIndex(a => a.email === user.email);
      await tx.user.update({ where: { id: user.id }, data: { passwordHash: hashes[index] } });
      await tx.validationLog.create({ data: { userId: user.id, entityType: 'User', entityId: user.id,
        action: 'TEST_ACCOUNT_PASSWORD_CHANGED', clientSource: 'scoped-test-fixture',
        detailsJson: { synthetic: true, source: 'USER_REQUESTED_OPERATOR_CHANGE', note: 'Password excluded; existing sessions revoked.' } } });
    }
    await tx.refreshToken.updateMany({ where: { userId: { in: rows.map(u => u.id) }, revoked: false }, data: { revoked: true } });
    return rows.length;
  }, { timeout: 60000 });
  const verified = await prisma.user.findMany({ where: { email: { in: accounts.map(a => a.email) } }, select: { passwordHash: true } });
  const passwordsMatch = (await Promise.all(verified.map(u => argon2.verify(u.passwordHash, password)))).every(Boolean);
  if (verified.length !== 14 || !passwordsMatch) throw new Error('Post-write verification failed.');
  console.log(JSON.stringify({ testAccountsUpdated: updated, passwordsVerified: true, priorSessionsRevoked: true,
    realAccountsChanged: false, emailVerificationUnchanged: true }));
}
main().catch(e => { console.error(e.code ? `Failed (${e.code}); secrets withheld.`
  : String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[redacted]').slice(0, 250)); process.exitCode = 1;
}).finally(async () => { await prisma?.$disconnect(); });
