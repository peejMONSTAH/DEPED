require('./local-preload.cjs');
const { backend, root, readSettings } = require('./local-runtime.cjs');
const path = require('node:path');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { PrismaClient } = require(path.join(backend, 'node_modules/@prisma/client'));
const argon2 = require(path.join(backend, 'node_modules/argon2'));
const { randomBytes } = require('node:crypto');
const prisma = new PrismaClient();
(async () => {
  const settings = readSettings();
  if (await prisma.user.count() === 0) {
    execFileSync(process.execPath, ['--require', path.join(__dirname, 'local-preload.cjs'),
      path.join(backend, 'node_modules/ts-node/dist/bin.js'), 'prisma/seed.ts'], { cwd: backend, env: process.env, stdio: 'inherit' });
  }
  const credentialsFile = path.join(backend, '.env.local-only.accounts.json');
  if (fs.existsSync(credentialsFile)) { console.log('Existing local demonstration accounts preserved.'); return; }
  require(path.join(backend, 'node_modules/ts-node/register/transpile-only'));
  const { initializePersonnelDocuments } = require(path.join(backend, 'src/controllers/personnel-documents.controller'));
  const imported = require(path.join(backend, 'src/config/prisma')).default;
  const roles = await prisma.role.findMany();
  const definitions = [
    ['ao', 'AO_II', 'Alex', 'Administrative Officer II'],
    ['hr', 'HRMO', 'Harper', 'Human Resource Management Officer'],
    ['teacher', 'TEACHING_PERSONNEL', 'Taylor', 'Teacher III'],
    ['staff', 'NON_TEACHING_PERSONNEL', 'Sam', 'Administrative Assistant II'],
  ];
  const accounts = [{ email: 'admin@deped.koronadal.gov.ph', password: settings.SEED_ADMIN_PASSWORD, role: 'SYSTEM_ADMIN' }];
  for (const [slug, role, name, designation] of definitions) {
    const email = `${slug}@digital201.test`;
    if (await prisma.user.findUnique({ where: { email } })) throw new Error('Local account collision; refusing password reset.');
    const password = randomBytes(14).toString('base64url') + 'Aa1!';
    await prisma.$transaction(async tx => {
      const u = await tx.user.create({ data: { email, passwordHash: await argon2.hash(password),
        roleId: roles.find(r => r.name === role).id, accountStatus: 'ACTIVE', deviceVerification: false,
        personnel: { create: { employeeId: `LOCAL-${slug.toUpperCase()}-001`, firstName: name, lastName: 'Demo',
          designation, school: 'Matulas Elementary School', district: 'District 1', status: 'ACTIVE', profileComplete: false } } },
        include: { personnel: true } });
      await initializePersonnelDocuments(u.personnel.id, role, tx);
    });
    accounts.push({ email, password, role });
  }
  fs.writeFileSync(credentialsFile, JSON.stringify({ warning: 'LOCAL DATABASE ONLY. Not production credentials.', accounts }, null, 2), { flag: 'wx', mode: 0o600 });
  // Only the local demo admin is exempted; ordinary account creation still uses verification.
  await prisma.user.update({ where: { email: accounts[0].email }, data: { deviceVerification: false } });
  await imported.$disconnect();
  console.log('Created five local-only demo logins. Private list: backend/.env.local-only.accounts.json');
})().catch(e => { console.error(e.code || e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
