import React from 'react';
import { CsForm9, POSTING_ACCEPT } from './csForm9';
import './cs-form-9.css';

interface Props {
  value: CsForm9;
  onChange: (next: CsForm9) => void;
  /** Shown when the published form can be attached in the same step. */
  file?: File | null;
  onFile?: (file: File | null) => void;
  /** The current attachment, when one is already on the cycle. */
  attachedName?: string | null;
}

type Field = { key: keyof CsForm9; label: string; required?: boolean; long?: boolean; hint?: string; type?: string; wide?: boolean };

const ITEM: Field[] = [
  { key: 'positionTitle', label: 'Position title', required: true, wide: true, hint: 'Add the parenthetical title, if any.' },
  { key: 'itemNumber', label: 'Plantilla item no.', required: true },
  { key: 'salaryGrade', label: 'Salary grade', required: true },
  { key: 'monthlySalary', label: 'Monthly salary (₱)', required: true },
  { key: 'placeOfAssignment', label: 'Place of assignment', required: true },
];
const QS: Field[] = [
  { key: 'education', label: 'Education', required: true, long: true },
  { key: 'training', label: 'Training', long: true },
  { key: 'experience', label: 'Experience', long: true },
  { key: 'eligibility', label: 'Eligibility', required: true, long: true },
  { key: 'competency', label: 'Competency / Area of specialization / Residency requirement', long: true, wide: true, hint: 'One per line, if applicable.' },
];
const SIGNATORY: Field[] = [
  { key: 'headName', label: 'Head of office', required: true },
  { key: 'headTitle', label: 'Position title' },
  { key: 'officeAddress', label: 'Complete office address', wide: true },
  { key: 'contact', label: 'Telephone / mobile and email', wide: true },
  { key: 'agencyName', label: 'Agency name' },
  { key: 'requestDate', label: 'Date of request', type: 'date' },
];

/** CS Form No. 9 (Revised 2025) fields for an open item, grouped as the form groups them. */
export const CsForm9Fields: React.FC<Props> = ({ value, onChange, file, onFile, attachedName }) => {
  const input = (f: Field) => {
    const id = `csf9-${f.key}`;
    const common = {
      id, value: value[f.key] ?? '', required: f.required, className: 'form-control',
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange({ ...value, [f.key]: e.target.value }),
    };
    return (
      <label key={f.key} className={`csf9__field${f.wide ? ' is-wide' : ''}`} htmlFor={id}>
        <span>{f.label}{f.required && <b aria-hidden="true"> *</b>}</span>
        {f.long ? <textarea rows={f.wide ? 3 : 2} {...common} /> : <input type={f.type || 'text'} {...common} />}
        {f.hint && <small>{f.hint}</small>}
      </label>
    );
  };
  return (
    <fieldset className="csf9">
      <legend>Publication · CS Form No. 9</legend>
      <h4>Vacant position</h4>
      <div className="csf9__grid">{ITEM.map(input)}</div>
      <h4>Qualification standards</h4>
      <div className="csf9__grid">{QS.map(input)}</div>
      <h4>Applications go to</h4>
      <div className="csf9__grid">{SIGNATORY.map(input)}</div>
      {onFile && (
        <>
          <h4>Signed copy</h4>
          <label className="csf9__file">
            <input type="file" accept={POSTING_ACCEPT} onChange={e => onFile(e.target.files?.[0] || null)} />
            <span>{file ? file.name : attachedName ? `Attached: ${attachedName}. Choose a file to replace it.` : 'Optional: attach the signed form as a PDF, PNG or JPG (up to 10 MB). Applicants can view it beside the publication.'}</span>
          </label>
        </>
      )}
    </fieldset>
  );
};
