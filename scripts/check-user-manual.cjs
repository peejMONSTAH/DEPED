const { chromium } = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const fs = require('node:fs');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage({ viewport: { width: 1000, height: 1200 }, deviceScaleFactor: 1 });
  const out = path.resolve(__dirname, '../tmp/manual-html-qa');
  fs.mkdirSync(out, { recursive: true });
  await page.goto(require('node:url').pathToFileURL(path.resolve(__dirname, '../docs/Digital-201-User-Manual.html')).href);
  const pages = page.locator('.page');
  const report = [];
  for (let i = 0; i < await pages.count(); i++) {
    report.push(await pages.nth(i).evaluate((el, index) => {
      const footer = el.querySelector('footer').getBoundingClientRect();
      const children = [...el.children].filter(c => c.tagName !== 'FOOTER');
      const bottom = Math.max(...children.map(c => c.getBoundingClientRect().bottom));
      return { page: index + 1, heading: el.querySelector('h1').textContent, footerClearance: Math.round(footer.top - bottom),
        horizontalOverflow: children.some(c => c.scrollWidth > c.clientWidth + 1) };
    }, i));
    await pages.nth(i).screenshot({ path: path.join(out, `page-${String(i + 1).padStart(2, '0')}.png`) });
  }
  console.log(JSON.stringify(report, null, 2));
  await browser.close();
  if (report.some(p => p.footerClearance < 8 || p.horizontalOverflow)) process.exitCode = 1;
})().catch(e => { console.error(e.message); process.exitCode = 1; });
