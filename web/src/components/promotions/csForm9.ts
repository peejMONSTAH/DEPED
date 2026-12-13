import apiClient from '../../api/client';

/** CS Form No. 9 (Revised 2025) details kept on a cycle as rulesConfigurationJson.csForm9. Mirrors backend/src/utils/cs-form-9.util.ts. */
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

export interface PostingFile { mimeType: string; fileName: string; uploadedAt: string }

// The signatory block rarely changes, so this browser remembers it for the next posting.
const SIGNATORY_KEY = 'd201.csForm9.signatory';
const SIGNATORY_FIELDS = ['agencyName', 'headName', 'headTitle', 'officeAddress', 'contact'] as const;

const today = () => new Date().toISOString().slice(0, 10);

export function emptyCsForm9(): CsForm9 {
  let saved: Partial<CsForm9> = {};
  try { saved = JSON.parse(localStorage.getItem(SIGNATORY_KEY) || '{}'); } catch { /* storage unavailable */ }
  return {
    agencyName: 'DEPARTMENT OF EDUCATION', positionTitle: '', itemNumber: '', salaryGrade: '', monthlySalary: '',
    education: '', training: 'None required', experience: 'None required', eligibility: '', competency: '', placeOfAssignment: '',
    headName: '', headTitle: 'Schools Division Superintendent',
    officeAddress: 'Schools Division Office of Koronadal City, South Cotabato', contact: '',
    ...Object.fromEntries(SIGNATORY_FIELDS.filter(k => saved[k]).map(k => [k, String(saved[k])])),
    requestDate: today(),
  };
}

export function rememberSignatory(form: CsForm9) {
  try { localStorage.setItem(SIGNATORY_KEY, JSON.stringify(Object.fromEntries(SIGNATORY_FIELDS.map(k => [k, form[k]])))); } catch { /* storage unavailable */ }
}

/** A blank form with the item's own facts already entered. */
export function csForm9ForItem(item: { positionTitle?: string; itemNumber?: string; salaryGrade?: number | string; department?: string; district?: string }): CsForm9 {
  const place = [item.department, item.district].filter(Boolean).join(', ');
  return { ...emptyCsForm9(), positionTitle: item.positionTitle || '', itemNumber: item.itemNumber || '', salaryGrade: item.salaryGrade != null ? String(item.salaryGrade) : '', placeOfAssignment: place };
}

export const REQUIRED_CS_FORM_9: Array<[keyof CsForm9, string]> = [
  ['positionTitle', 'Position title'], ['itemNumber', 'Plantilla item no.'], ['salaryGrade', 'Salary grade'],
  ['monthlySalary', 'Monthly salary'], ['education', 'Education'], ['eligibility', 'Eligibility'],
  ['placeOfAssignment', 'Place of assignment'], ['headName', 'Head of office'],
];
export const missingCsForm9 = (f: CsForm9) => REQUIRED_CS_FORM_9.filter(([k]) => !f[k]?.trim()).map(([, label]) => label);

const apiMessage = async (err: any, fallback: string) => {
  const data = err?.response?.data;
  if (data instanceof Blob) { try { return JSON.parse(await data.text()).message || fallback; } catch { return fallback; } }
  return data?.message || fallback;
};

/** Download the official workbook filled for this cycle. Resolves to an error message, or null when it downloaded. */
export async function downloadCsForm9(cycleId: number, itemNumber?: string): Promise<string | null> {
  try {
    const r = await apiClient.get(`/promotions/cycles/${cycleId}/cs-form-9`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = url; a.download = `CS-Form-9-${(itemNumber || String(cycleId)).replace(/[^a-zA-Z0-9_.-]/g, '_')}.xlsm`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return null;
  } catch (err) { return apiMessage(err, 'CS Form No. 9 could not be downloaded.'); }
}

export async function attachPosting(cycleId: number, file: File): Promise<PostingFile> {
  const body = new FormData();
  body.append('file', file);
  try { return (await apiClient.post(`/promotions/cycles/${cycleId}/posting`, body)).data.data.postingFile; }
  catch (err) { throw new Error(await apiMessage(err, 'The published form could not be attached.')); }
}

export const POSTING_ACCEPT = 'application/pdf,image/png,image/jpeg';
export const postingUrl = (cycleId: number) => `/promotions/cycles/${cycleId}/posting`;
