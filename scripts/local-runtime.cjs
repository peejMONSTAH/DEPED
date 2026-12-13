// This launcher deliberately never reads backend/.env or Railway variables.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const backend = path.join(root, 'backend');
const settingsFile = path.join(backend, '.env.local-only.json');
function readSettings() {
  const env = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const url = new URL(env[key]);
    if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/digital201_local')
      throw new Error('Refusing non-local database settings.');
  }
  if (env.NODE_ENV !== 'development' || env.API_HOST !== '127.0.0.1'
    || env.DOCUMENT_STORAGE !== 'local' || env.SMTP_HOST !== '127.0.0.1') throw new Error('Unsafe local runtime configuration.');
  return env;
}
function childEnv(settings) {
  // Keep OS/tooling paths but discard inherited deployment/application settings.
  const env = {};
  for (const key of Object.keys(process.env)) {
    if (!/^(DATABASE|DIRECT_URL|SUPABASE|SMTP|MAILTRAP|JWT|BOOTSTRAP|SEED_|RAILWAY|DOCUMENT_STORAGE|VITE_|NODE_ENV|NODE_OPTIONS|WORKFLOW_|HR_DIRECT|CLIENT_URL|CORS_ORIGIN|API_HOST|PORT|ALLOW_REMOTE)/i.test(key)) env[key] = process.env[key];
  }
  return { ...env, ...settings };
}
function runNode(file, args, settings) {
  execFileSync(process.execPath, [file, ...args], { cwd: backend, env: childEnv(settings), stdio: 'inherit' });
}
function docker(args) { return execFileSync('docker.exe', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
async function setup() {
  if (!fs.existsSync(settingsFile)) {
    const password = randomBytes(24).toString('hex');
    const db = `postgresql://digital201:${password}@127.0.0.1:55432/digital201_local?schema=public`;
    const env = {
      NODE_ENV: 'development', API_HOST: '127.0.0.1', PORT: '5000', DATABASE_URL: db, DIRECT_URL: db,
      JWT_ACCESS_SECRET: randomBytes(48).toString('hex'), JWT_REFRESH_SECRET: randomBytes(48).toString('hex'),
      DOCUMENT_STORAGE: 'local', CLIENT_URL: 'http://localhost:5173', CORS_ORIGIN: 'http://localhost:5173',
      HR_DIRECT_REVIEW: 'on', WORKFLOW_OUTBOX_ENABLED: 'true',
      SMTP_HOST: '127.0.0.1', SMTP_PORT: '11025', SMTP_SECURE: 'false', SMTP_USER: 'local', SMTP_PASS: 'local',
      EMAIL_FROM: 'Digital 201 Local <noreply@digital201.test>',
      SEED_ADMIN_PASSWORD: randomBytes(18).toString('base64url') + 'Aa1!',
    };
    fs.writeFileSync(settingsFile, JSON.stringify(env, null, 2), { flag: 'wx', mode: 0o600 });
  }
  const settings = readSettings();
  const names = docker(['ps', '-a', '--format', '{{.Names}}']).split(/\r?\n/);
  for (const name of ['digital201-local-db', 'digital201-local-mail']) {
    if (names.includes(name)) {
      if (docker(['inspect', '--format', '{{index .Config.Labels "digital201.purpose"}}', name]) !== 'local-only')
        throw new Error(`Existing ${name} is not owned by this local setup; nothing replaced.`);
      docker(['start', name]);
    } else if (name.endsWith('-db')) {
      docker(['run', '-d', '--name', name, '--label', 'digital201.purpose=local-only',
        '-p', '127.0.0.1:55432:5432', '-v', 'digital201-local-postgres:/var/lib/postgresql/data',
        '-e', 'POSTGRES_USER=digital201', '-e', `POSTGRES_PASSWORD=${new URL(settings.DATABASE_URL).password}`,
        '-e', 'POSTGRES_DB=digital201_local', 'postgres:16-alpine']);
    } else {
      docker(['run', '-d', '--name', name, '--label', 'digital201.purpose=local-only',
        '-p', '127.0.0.1:11025:1025', '-p', '127.0.0.1:18025:8025',
        '-e', 'MP_SMTP_AUTH_ACCEPT_ANY=1', '-e', 'MP_SMTP_AUTH_ALLOW_INSECURE=1',
        'public.ecr.aws/supabase/mailpit:v1.30.2']);
    }
  }
  for (let attempt = 0; attempt < 30; attempt++) {
    try { docker(['exec', 'digital201-local-db', 'pg_isready', '-U', 'digital201', '-d', 'digital201_local']); break; }
    catch { if (attempt === 29) throw new Error('Local PostgreSQL did not become ready.'); await new Promise(r => setTimeout(r, 1000)); }
  }
  const prismaCli = path.join(backend, 'node_modules/prisma/build/index.js');
  runNode(prismaCli, ['generate'], settings);
  runNode(prismaCli, ['migrate', 'deploy'], settings);
  runNode(path.join(__dirname, 'local-seed.cjs'), [], settings);
  console.log('Local setup ready. Production configuration was not changed.');
}
function start() {
  const settings = readSettings();
  for (const name of ['digital201-local-db', 'digital201-local-mail']) docker(['start', name]);
  const preload = path.join(__dirname, 'local-preload.cjs');
  const api = spawn(process.execPath, ['--require', preload, path.join(backend, 'node_modules/ts-node-dev/lib/bin.js'),
    '--respawn', '--transpile-only', 'src/index.ts'], { cwd: backend, env: { ...childEnv(settings), NODE_OPTIONS: `--require="${preload.replace(/\\/g, '/')}"` }, stdio: 'inherit' });
  const web = spawn(process.execPath, [path.join(root, 'web/node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort'],
    { cwd: path.join(root, 'web'), env: { ...childEnv(settings), VITE_API_URL: '/api/v1' }, stdio: 'inherit' });
  console.log('LOCAL ONLY: http://localhost:5173 | Captured email: http://127.0.0.1:18025');
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    for (const child of [api, web]) {
      if (!child.pid) continue;
      if (process.platform === 'win32') {
        // End only the exact process trees started by this launcher, including its watcher.
        try { execFileSync('taskkill.exe', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
      } else child.kill();
    }
  };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  api.on('exit', () => { if (!stopping) { stop(); process.exitCode = 1; } });
  web.on('exit', () => { if (!stopping) { stop(); process.exitCode = 1; } });
}
if (require.main === module) {
  Promise.resolve().then(() => process.argv.includes('--setup') ? setup() : start()).catch(e => {
    console.error('Local setup failed: ' + String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL redacted]').slice(0, 800));
    process.exitCode = 1;
  });
}
module.exports = { readSettings, childEnv, root, backend };
