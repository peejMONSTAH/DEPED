import PizZip from 'pizzip';

/**
 * CS Form No. 9 (Revised 2025), Request for Publication of Vacant Positions.
 *
 * The details HR enters when it opens an item are kept on the cycle under
 * rulesConfigurationJson.csForm9, and the official CSC workbook is filled from
 * them. The workbook is edited in place (sheet XML only) so its macros, agency
 * list, validations and print layout stay exactly as the CSC issued them.
 */
export interface CsForm9 {
  agencyName: string;
  positionTitle: string;
  itemNumber: string;
  salaryGrade: string;
  monthlySalary: string;
  education: string;
  training: string;
  experience: string;
  eligibility: string;
  competency: string;
  placeOfAssignment: string;
  headName: string;
  headTitle: string;
  officeAddress: string;
  contact: string;
  requestDate: string;
}

const LIMITS: Record<keyof CsForm9, number> = {
  agencyName: 200, positionTitle: 200, itemNumber: 80, salaryGrade: 10, monthlySalary: 20,
  education: 1000, training: 1000, experience: 1000, eligibility: 1000, competency: 1500,
  placeOfAssignment: 300, headName: 150, headTitle: 150, officeAddress: 300, contact: 300, requestDate: 20,
};

export const CS_FORM_9_DEFAULTS = { agencyName: 'DEPARTMENT OF EDUCATION', training: 'None required', experience: 'None required' };

/** Keep only known fields, as trimmed strings within their limits. Returns null when nothing was entered. */
export function normalizeCsForm9(input: unknown): CsForm9 | null {
  if (!input || typeof input !== 'object') return null;
  const src = input as Record<string, unknown>;
  const out = {} as CsForm9;
  let any = false;
  for (const key of Object.keys(LIMITS) as Array<keyof CsForm9>) {
    const v = src[key];
    out[key] = v == null ? '' : String(v).trim().slice(0, LIMITS[key]);
    if (out[key]) any = true;
  }
  return any ? out : null;
}

/** Cycle rules as browsers receive them: the attached posting's storage key stays on the server. */
export function withoutStorageKeys<T>(rules: T): T {
  const r = rules as Record<string, any> | null;
  if (!r?.postingFile?.key) return rules;
  const { key: _key, ...postingFile } = r.postingFile;
  return { ...r, postingFile } as T;
}

/** The fields a posting must carry before the form can be filled. */
export function missingCsForm9Fields(f: CsForm9): string[] {
  const need: Array<[keyof CsForm9, string]> = [
    ['positionTitle', 'Position title'], ['itemNumber', 'Plantilla item no.'], ['salaryGrade', 'Salary grade'],
    ['monthlySalary', 'Monthly salary'], ['education', 'Education'], ['eligibility', 'Eligibility'],
    ['placeOfAssignment', 'Place of assignment'], ['headName', 'Head of office'],
  ];
  return need.filter(([k]) => !f[k]).map(([, label]) => label);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const formatLongDate = (d: Date | string) => {
  const date = typeof d === 'string' ? new Date(d.length === 10 ? `${d}T00:00:00` : d) : d;
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
};

/** Write one cell, keeping its style unless a new one is given. Cells missing from the row are inserted in column order. */
function setCell(xml: string, ref: string, value: string | number | null, style?: number): string {
  const row = ref.replace(/^[A-Z]+/, '');
  const rowRe = new RegExp(`<row r="${row}"([^>]*?)(/>|>([\\s\\S]*?)</row>)`);
  const m = rowRe.exec(xml);
  if (!m) throw new Error(`CS Form 9 template is missing row ${row}.`);
  const body = m[3] ?? '';
  const cellRe = new RegExp(`<c r="${ref}"(?: [^>]*?)?(?:/>|>[\\s\\S]*?</c>)`);
  const existing = cellRe.exec(body);
  const keptStyle = style ?? Number(/ s="(\d+)"/.exec(existing?.[0] ?? '')?.[1] ?? NaN);
  const s = Number.isFinite(keptStyle) ? ` s="${keptStyle}"` : '';
  const cell = value === null || value === ''
    ? `<c r="${ref}"${s}/>`
    : typeof value === 'number'
      ? `<c r="${ref}"${s}><v>${value}</v></c>`
      : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(value)}</t></is></c>`;
  let next: string;
  if (existing) next = body.replace(cellRe, cell);
  else {
    const col = (r: string) => r.replace(/\d+$/, '').split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
    const cells = body.match(/<c r="[A-Z]+\d+"(?: [^>]*?)?(?:\/>|>[\s\S]*?<\/c>)/g) || [];
    const at = cells.findIndex(c => col(/r="([A-Z]+\d+)"/.exec(c)![1]) > col(ref));
    next = at < 0 ? body + cell : body.replace(cells[at], cell + cells[at]);
  }
  return xml.replace(m[0], `<row r="${row}"${m[1]}>${next}</row>`);
}

const numberOrText = (v: string) => {
  const n = Number(v.replace(/[,\s₱]/g, ''));
  return v && Number.isFinite(n) ? n : v;
};

/** Fill the official workbook for one open item. `deadline` is the last day to apply. */
export function fillCsForm9(template: Buffer, f: CsForm9, deadline: Date | string, postingDate: Date | string): Buffer {
  const zip = new PizZip(template);
  const read = (p: string) => {
    const file = zip.file(p);
    if (!file) throw new Error(`CS Form 9 template is missing ${p}.`);
    return file.asText();
  };

  // Copies of template styles with a different alignment: wrapping for long qualification text,
  // shrink-to-fit for the one-line signature block.
  let styles = read('xl/styles.xml');
  const xfs = /<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/.exec(styles)!;
  const list = xfs[2].match(/<xf [^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g)!;
  const added: string[] = [];
  const variant = (from: number, alignment: string) => {
    let xf = list[from].replace(/<alignment[^>]*\/>/, '').replace(/ applyAlignment="1"/, '');
    xf = xf.endsWith('/>')
      ? xf.replace(/\/>$/, ` applyAlignment="1"><alignment ${alignment}/></xf>`)
      : xf.replace(/^(<xf [^>]*?)>/, `$1 applyAlignment="1"><alignment ${alignment}/>`);
    added.push(xf);
    return list.length + added.length - 1;
  };
  const styleOf = (sheet: string, ref: string) => Number(new RegExp(`<c r="${ref}" s="(\\d+)"`).exec(sheet)?.[1] ?? 0);
  const wrapStyle = variant(6, 'vertical="top" wrapText="1"');
  const sheet1 = read('xl/worksheets/sheet1.xml');
  const fitStyles = Object.fromEntries(['B44', 'B45', 'B46', 'B47'].map(ref => [ref, variant(styleOf(sheet1, ref), 'horizontal="center" shrinkToFit="1"')]));
  styles = styles.replace(xfs[0], `<cellXfs count="${list.length + added.length}">${xfs[2]}${added.join('')}</cellXfs>`);
  zip.file('xl/styles.xml', styles);

  const agency = f.agencyName || CS_FORM_9_DEFAULTS.agencyName;
  const sg = numberOrText(f.salaryGrade);
  const monthly = numberOrText(f.monthlySalary);
  const closing = formatLongDate(deadline);

  let s1 = read('xl/worksheets/sheet1.xml');
  s1 = setCell(s1, 'A4', agency);
  // A9 joins the agency into its sentence by formula; refresh the cached text for viewers that do not recalculate.
  s1 = s1.replace(/(<c r="A9"[^>]*><f>[\s\S]*?<\/f><v[^>]*>)[\s\S]*?(<\/v>)/,
    `$1${esc(`        We hereby request the publication in the CSC Job Portal of the following vacant positions, which are authorized to be filled at the ${agency}:`)}$2`);
  s1 = setCell(s1, 'I11', f.headName.toUpperCase());
  s1 = setCell(s1, 'I12', f.headTitle || 'Head of Office');
  s1 = setCell(s1, 'J14', formatLongDate(f.requestDate || postingDate));
  const row: Array<[string, string | number]> = [
    ['B18', f.positionTitle], ['C18', f.itemNumber], ['D18', sg], ['E18', monthly], ['F18', f.education],
    ['G18', f.training || CS_FORM_9_DEFAULTS.training], ['H18', f.experience || CS_FORM_9_DEFAULTS.experience],
    ['I18', f.eligibility], ['J18', f.competency], ['K18', f.placeOfAssignment],
  ];
  for (const [ref, v] of row) s1 = setCell(s1, ref, v, wrapStyle);
  // Grow the row to its tallest cell: about 0.65 characters fit per unit of column width, 13.5pt per line.
  const widths: Record<string, number> = { B: 30, C: 12.5, D: 7.4, E: 9.7, F: 16.9, G: 15, H: 16, I: 14.1, J: 14.9, K: 12.7 };
  const lines = Math.max(1, ...row.map(([ref, v]) => String(v).split('\n')
    .reduce((n, part) => n + Math.max(1, Math.ceil(part.length / (widths[ref[0]] * 0.65))), 0)));
  s1 = s1.replace(/<row r="18"([^>]*?) ht="[\d.]+"/, `<row r="18"$1 ht="${Math.min(409, Math.max(16.5, (lines + 1) * 13.5))}"`);
  s1 = setCell(s1, 'H30', closing);
  s1 = setCell(s1, 'B44', f.headName.toUpperCase(), fitStyles.B44);
  s1 = setCell(s1, 'B45', f.headTitle || 'Head of Office', fitStyles.B45);
  s1 = setCell(s1, 'B46', f.officeAddress, fitStyles.B46);
  s1 = setCell(s1, 'B47', f.contact, fitStyles.B47);
  zip.file('xl/worksheets/sheet1.xml', s1);

  // Sheet2 is the row the CSC Job Portal imports.
  let s2 = read('xl/worksheets/sheet2.xml');
  const portal: Array<[string, string | number]> = [
    ['A2', agency], ['B2', f.placeOfAssignment], ['C2', f.positionTitle], ['D2', f.itemNumber], ['E2', sg],
    ['F2', typeof monthly === 'number' ? monthly * 12 : monthly], ['G2', f.eligibility], ['H2', f.education],
    ['I2', f.training || CS_FORM_9_DEFAULTS.training], ['J2', f.experience || CS_FORM_9_DEFAULTS.experience], ['K2', f.competency],
    ['L2', `Interested and qualified applicants should signify their interest in writing through an application letter addressed to ${f.headName}, ${f.headTitle}, not later than ${closing}.`],
    ['M2', formatLongDate(postingDate)], ['N2', closing],
  ];
  for (const [ref, v] of portal) s2 = setCell(s2, ref, v);
  zip.file('xl/worksheets/sheet2.xml', s2);

  // Recalculate the agency sentence on open.
  zip.file('xl/workbook.xml', read('xl/workbook.xml').replace(/<calcPr ([^>]*?)\/>/, (all, attrs) => (/fullCalcOnLoad/.test(attrs) ? all : `<calcPr ${attrs} fullCalcOnLoad="1"/>`)));

  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}
