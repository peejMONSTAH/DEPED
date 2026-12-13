require('ts-node/register/transpile-only');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const PizZip = require('pizzip');
const { fillCsForm9, normalizeCsForm9, missingCsForm9Fields } = require('../src/utils/cs-form-9.util');

const template = fs.readFileSync(path.join(__dirname, '..', 'templates', 'CS-Form-9-Request-for-Publication.xlsm'));
const form = normalizeCsForm9({
  positionTitle: 'Teacher III', itemNumber: 'OSEC-DECSB-TCH3-1-2026', salaryGrade: '13', monthlySalary: '35,434',
  education: "Bachelor's degree in Education & 6 units <professional>", eligibility: 'RA 1080 (Teacher)',
  competency: '1. Curriculum delivery.\n2. Communication.', placeOfAssignment: 'Matulas ES, District 1',
  headName: 'Maria Santos', headTitle: 'Schools Division Superintendent', officeAddress: 'SDO Koronadal City',
  contact: 'koronadal.city@deped.gov.ph', requestDate: '2026-10-10', unknown: 'dropped',
});

test('the official CS Form No. 9 workbook is filled in place, keeping its macros and sheets', () => {
  const zip = new PizZip(fillCsForm9(template, form, '2026-11-10', '2026-10-10'));
  assert.ok(zip.file('xl/vbaProject.bin'), 'macros are kept');
  const s1 = zip.file('xl/worksheets/sheet1.xml').asText();
  for (const text of ['DEPARTMENT OF EDUCATION', 'MARIA SANTOS', 'Schools Division Superintendent', 'Teacher III',
    'OSEC-DECSB-TCH3-1-2026', 'November 10, 2026', 'October 10, 2026', 'Matulas ES, District 1', 'None required']) {
    assert.ok(s1.includes(text), `Sheet1 shows ${text}`);
  }
  assert.match(s1, /<c r="E18"[^>]*><v>35434<\/v><\/c>/, 'monthly salary is a number');
  assert.ok(s1.includes('&amp; 6 units &lt;professional&gt;'), 'text is XML-escaped');
  assert.ok(!s1.includes('unknown') && !s1.includes('dropped'));
  const s2 = zip.file('xl/worksheets/sheet2.xml').asText();
  assert.match(s2, /<c r="F2"[^>]*><v>425208<\/v><\/c>/, 'the portal row carries the annual salary');
  assert.match(zip.file('xl/workbook.xml').asText(), /fullCalcOnLoad="1"/);
  assert.match(zip.file('xl/styles.xml').asText(), /wrapText="1"/);
});

test('the form reports what it still needs and ignores empty input', () => {
  assert.equal(normalizeCsForm9({}), null);
  assert.equal(normalizeCsForm9(null), null);
  assert.deepEqual(missingCsForm9Fields(normalizeCsForm9({ positionTitle: 'Teacher I' })),
    ['Plantilla item no.', 'Salary grade', 'Monthly salary', 'Education', 'Eligibility', 'Place of assignment', 'Head of office']);
  assert.deepEqual(missingCsForm9Fields(form), []);
});

test('only HR saves the form and attaches the posting; personnel can only view the posting', () => {
  const routes = fs.readFileSync(path.join(__dirname, '..', 'src', 'routes', 'promotions.routes.ts'), 'utf8');
  assert.match(routes, /get\('\/cycles\/:id\/cs-form-9', authorize\('HRMO', 'AO_II'\)/);
  assert.match(routes, /put\('\/cycles\/:id\/cs-form-9', authorize\('HRMO'\)/);
  assert.match(routes, /post\('\/cycles\/:id\/posting', authorize\('HRMO'\)/);
  assert.match(routes, /get\('\/cycles\/:id\/posting', authorize\('HRMO', 'AO_II', 'TEACHING_PERSONNEL', 'NON_TEACHING_PERSONNEL'\)/);
});

test('the signature block keeps its own template style, made shrink-to-fit', () => {
  const zip = new PizZip(fillCsForm9(template, form, '2026-11-10', '2026-10-10'));
  const original = /<c r="B46" s="(\d+)"/.exec(new PizZip(template).file('xl/worksheets/sheet1.xml').asText())[1];
  const styles = /<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(zip.file('xl/styles.xml').asText())[1].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
  const used = Number(/<c r="B46" s="(\d+)"/.exec(zip.file('xl/worksheets/sheet1.xml').asText())[1]);
  assert.match(styles[used], /shrinkToFit="1"/);
  assert.equal(styles[used].match(/borderId="(\d+)"/)[1], styles[Number(original)].match(/borderId="(\d+)"/)[1], 'keeps the underline border');
});
