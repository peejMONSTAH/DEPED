// Editable vector source generator. No background rectangle: transparent export.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('C:/Users/USER/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const out = path.resolve(__dirname, '../docs');
const pieces = [];
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function text(x, y, lines, size = 21, bold = false, anchor = 'middle') {
  pieces.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Times New Roman, Times, serif" font-size="${size}"${bold ? ' font-weight="bold"' : ''}>${lines.map((s, i) => `<tspan x="${x}" dy="${i ? size * 1.22 : 0}">${esc(s)}</tspan>`).join('')}</text>`);
}
function node(x, y, w, h, stereotype, title) {
  pieces.push(`<path d="M${x},${y}l16,-16h${w}v${h}l-16,16M${x + w},${y}l16,-16M${x},${y}h${w}v${h}H${x}Z" fill="white" stroke="#202020" stroke-width="2"/>`);
  text(x + w / 2, y + 26, [`«${stereotype}»`], 19);
  text(x + w / 2, y + 55, [title], 25, true);
}
function artifact(x, y, w, h, title, lines) {
  pieces.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white" stroke="#333" stroke-width="1.5"/>`);
  const compact = h < 100;
  text(x + w / 2, y + (compact ? 18 : 24), ['«artifact»'], compact ? 16 : 18);
  text(x + w / 2, y + (compact ? 40 : 50), [title], compact ? 21 : 22, true);
  if (lines.length) text(x + w / 2, y + (compact ? 63 : 79), lines, compact ? 18 : 20);
}
function actor(x, y, title) {
  pieces.push(`<g fill="white" stroke="#202020" stroke-width="2.5"><circle cx="${x}" cy="${y}" r="14"/><path d="M${x},${y + 14}v42m-28,-26h56m-28,26l-24,32m24,-32l24,32" fill="none"/></g>`);
  text(x, y + 116, ['«actor»', ...title], 21);
}
function line(d, both = false) {
  pieces.push(`<path d="${d}" fill="none" stroke="#222" stroke-width="2" marker-end="url(#arrow)"${both ? ' marker-start="url(#arrow)"' : ''}/>`);
}
function label(x, y, lines, width = 220) {
  const h = lines.length * 24 + 12;
  pieces.push(`<rect x="${x - width / 2}" y="${y - 20}" width="${width}" height="${h}" fill="white"/>`);
  text(x, y, lines, 19);
}
pieces.push(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200" viewBox="0 0 1600 1200"><title>Digital 201 — Android APK and Web Deployment Diagram</title><desc>Personnel install the Android APK from MediaFire. Android and web clients connect to the Railway backend through HTTPS REST and server-sent events. Railway hosts the React frontend and Express backend. The backend connects to Supabase PostgreSQL, private Supabase Storage, and Mailtrap.</desc><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="#222"/></marker></defs><g fill="#161616">`);
// Actors and their access devices.
actor(770, 35, ['Teaching and Non-Teaching', 'Personnel']);
actor(1300, 35, ['Teaching and Non-Teaching Personnel,', 'AO II / HRMO / System Administrator']);
line('M770 204V237');
line('M1300 204V237');
node(70, 245, 390, 230, 'externalService', 'MediaFire / APK Distribution');
artifact(92, 319, 346, 134, 'Digital 201 Android APK', ['Release build · v1.1.1', 'Installable .apk package']);
node(585, 245, 370, 230, 'device', 'Android Mobile Phone');
artifact(607, 319, 326, 134, 'Digital 201 Mobile App', ['Flutter Android application', 'Personnel access']);
node(1090, 245, 430, 230, 'device', 'Desktop / Laptop Computer');
pieces.push('<rect x="1112" y="315" width="386" height="142" fill="white" stroke="#333" stroke-width="1.5"/>');
text(1305, 341, ['«executionEnvironment»', 'Web Browser'], 20);
artifact(1134, 380, 342, 63, 'React Web Application', []);
line('M460 363H585');
label(524, 311, ['HTTPS / APK', 'download & install'], 120);
// Outer frame groups cloud resources without implying all are Railway services.
pieces.push('<rect x="50" y="570" width="1490" height="330" fill="white" stroke="#222" stroke-width="2"/>');
text(75, 607, ['Cloud Deployment Environment'], 27, true, 'start');
pieces.push('<rect x="75" y="631" width="953" height="247" fill="white" stroke="#555" stroke-width="1.5"/>');
text(97, 662, ['Railway Hosting Environment'], 24, true, 'start');
node(105, 696, 335, 160, 'executionEnvironment', 'Frontend Service');
artifact(123, 762, 299, 76, 'React Website', ['Nginx · Vite build files']);
node(590, 696, 405, 160, 'executionEnvironment', 'Backend Service');
artifact(608, 762, 369, 76, 'Node.js / Express API', ['JWT · workflow · SSE · OCR']);
node(1080, 645, 420, 210, 'externalService', 'Supabase PostgreSQL');
artifact(1100, 713, 380, 121, 'Digital 201 Database', ['Accounts · personnel records', 'Applications · transactions · audit']);
// Orthogonal communication paths, isolated from node text.
line('M770 475V680', true);
label(770, 533, ['HTTPS / REST API + SSE'], 250);
line('M1245 475V540H273V680', true);
label(355, 533, ['HTTPS / Web files'], 210);
line('M1390 475V562H1015V672H930V680', true);
label(1292, 554, ['HTTPS / REST API + SSE'], 250);
line('M440 801H590');
label(514, 742, ['API requests', '(HTTPS)'], 132);
line('M995 747H1080', true);
label(1050, 684, ['PostgreSQL', '/ Prisma'], 130);
// Private object storage and transactional email are separate external services.
node(100, 1000, 510, 165, 'externalService', 'Supabase Storage');
artifact(120, 1068, 470, 77, 'Private Document Bucket', ['201 files and requirement attachments']);
node(1000, 1000, 510, 165, 'externalService', 'Mailtrap');
artifact(1020, 1068, 470, 77, 'Transactional Email Service', ['Setup links · codes · workflow notices']);
line('M700 856V945H355V984', true);
label(469, 943, ['HTTPS / Storage API'], 220);
line('M880 856V945H1255V984');
label(1128, 943, ['HTTPS API / SMTP'], 210);
pieces.push('</g></svg>');
const svg = pieces.join('\n');
const svgPath = path.join(out, 'DIGITAL201-APK-DEPLOYMENT.svg');
fs.writeFileSync(svgPath, svg);
(async () => {
  // 7200 × 5400 pixels, alpha channel preserved; SVG remains resolution-independent.
  await sharp(Buffer.from(svg), { density: 432 }).resize(7200, 5400).png().withMetadata({ density: 600 })
    .toFile(path.join(out, 'DIGITAL201-APK-DEPLOYMENT.png'));
  await sharp(Buffer.from(svg)).resize(1600, 1200).flatten({ background: '#fff' }).png().toFile(path.join(out, 'DIGITAL201-APK-DEPLOYMENT-preview.png'));
  console.log('Created transparent SVG and 7200 × 5400 PNG.');
})().catch(e => { console.error(e.message); process.exitCode = 1; });
