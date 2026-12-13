const fs = require('node:fs');
const path = require('node:path');
const { root, backend, readSettings } = require('./local-runtime.cjs');
const { chromium } = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const nodemailer = require(path.join(backend, 'node_modules/nodemailer'));
(async () => {
  const settings = readSettings();
  const accounts = JSON.parse(fs.readFileSync(path.join(backend, '.env.local-only.accounts.json'), 'utf8')).accounts;
  const logins = ['DIGITAL 201 LOCAL ONLY', 'Website: http://localhost:5173', 'Email inbox: http://127.0.0.1:18025',
    'These accounts exist only in the separate local database. Demo logins do not require email codes.', ''];
  for (const a of accounts) logins.push(`ROLE: ${a.role}`, `EMAIL: ${a.email}`, `PASSWORD: ${a.password}`, '');
  fs.writeFileSync(path.join(backend, '.env.local-only-logins.txt'), logins.join('\r\n'), { mode: 0o600 });
  const smtp = nodemailer.createTransport({ host: settings.SMTP_HOST, port: Number(settings.SMTP_PORT), secure: false,
    auth: { user: settings.SMTP_USER, pass: settings.SMTP_PASS } });
  await smtp.verify();
  await smtp.sendMail({ from: settings.EMAIL_FROM, to: 'check@digital201.test', subject: 'Local email catcher verification',
    text: 'Digital 201 local email is working. This message stays in the local inbox.' });
  console.log('Local SMTP authentication and captured test email passed.');
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
  const errors = [], externalRequests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!['localhost', '127.0.0.1'].includes(new URL(r.url()).hostname)) externalRequests.push(new URL(r.url()).hostname); });
  const account = accounts.find(a => a.role === 'TEACHING_PERSONNEL');
  await page.goto('http://localhost:5173/login');
  await page.locator('#email').fill(account.email);
  await page.locator('#password').fill(account.password);
  await page.locator('#login-submit-btn').click();
  await page.waitForURL('**/personnel/home', { timeout: 30000 });
  await page.getByText('Privacy Notice', { exact: false }).first().waitFor({ timeout: 15000 });
  fs.mkdirSync(path.join(root, 'tmp/local-only-qa'), { recursive: true });
  await page.screenshot({ path: path.join(root, 'tmp/local-only-qa/first-login.png') });
  console.log(JSON.stringify({ browserSignIn: true, landedOn: new URL(page.url()).pathname,
    privacyNoticePresented: true, privacyConsentNotAcceptedByAutomation: true, browserErrors: errors,
    externalHostsRequested: [...new Set(externalRequests)] }));
  await browser.close();
  if (errors.length || externalRequests.length) process.exitCode = 1;
})().catch(e => { console.error(e.message); process.exitCode = 1; });
