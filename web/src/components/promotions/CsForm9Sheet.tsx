import React from 'react';
import { CsForm9 } from './csForm9';
import './cs-form-9-sheet.css';

const longDate = (d?: string | null) => {
  if (!d) return '';
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};
const money = (v: string) => (/^[\d,.\s]+$/.test(v) ? Number(v.replace(/[,\s]/g, '')).toLocaleString('en-US') : v);

/**
 * The publication as CS Form No. 9 (Revised 2025) lays it out: the same rows, columns and wording,
 * filled from the cycle. This is what applicants read; the .xlsm download is the copy for the CSC.
 */
export const CsForm9Sheet: React.FC<{ form: CsForm9; deadline?: string | null }> = ({ form, deadline }) => {
  const agency = form.agencyName || 'DEPARTMENT OF EDUCATION';
  const closing = longDate(deadline);
  return (
    <div className="csf9-sheet-scroll">
      <article className="csf9-sheet" aria-label="CS Form No. 9, Request for Publication of Vacant Positions">
        <header className="csf9-sheet__top">
          <div className="csf9-sheet__code"><strong>CS Form No. 9</strong><span>Revised 2025</span></div>
          <div className="csf9-sheet__box">Electronic copy to be submitted to the CSC FO must be in MS Excel format</div>
        </header>
        <div className="csf9-sheet__title">
          <span>Republic of the Philippines</span>
          <strong className="is-agency">{agency}</strong>
          <strong>Request for Publication of Vacant Positions</strong>
        </div>
        <p className="csf9-sheet__to">To: CIVIL SERVICE COMMISSION (CSC)</p>
        <div className="csf9-sheet__intro">
          <p>We hereby request the publication in the CSC Job Portal of the following vacant positions, which are authorized to be filled at the {agency}:</p>
          <div className="csf9-sheet__sign">
            <span className="is-name">{form.headName.toUpperCase()}</span>
            <span>{form.headTitle}</span>
            <span className="is-date"><em>Date:</em><u>{longDate(form.requestDate)}</u></span>
          </div>
        </div>
        <table className="csf9-sheet__table">
          <colgroup>
            <col style={{ width: '3%' }} /><col style={{ width: '13%' }} /><col style={{ width: '11%' }} /><col style={{ width: '5%' }} /><col style={{ width: '5.5%' }} />
            <col style={{ width: '9.5%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '8%' }} /><col style={{ width: '13%' }} /><col style={{ width: '9%' }} />
          </colgroup>
          <thead>
            <tr>
              <th rowSpan={2}>No.</th>
              <th rowSpan={2}>Position Title (Parenthetical Title, if applicable)</th>
              <th rowSpan={2}>Plantilla Item No.</th>
              <th rowSpan={2}>Salary/ Job/ Pay Grade</th>
              <th rowSpan={2}>Monthly Salary</th>
              <th colSpan={5}>Qualification Standards</th>
              <th rowSpan={2}>Place of Assignment</th>
            </tr>
            <tr>
              <th>Education</th><th>Training</th><th>Experience</th><th>Eligibility</th>
              <th><em>Competency / Area of Specialization/ Residency Requirement</em> (if applicable)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="is-c">1</td>
              <td className="is-c">{form.positionTitle}</td>
              <td className="is-c">{form.itemNumber}</td>
              <td className="is-c">{form.salaryGrade}</td>
              <td className="is-r">{money(form.monthlySalary)}</td>
              <td>{form.education}</td>
              <td className="is-c">{form.training || 'None required'}</td>
              <td className="is-c">{form.experience || 'None required'}</td>
              <td className="is-c">{form.eligibility}</td>
              <td className="is-pre">{form.competency}</td>
              <td>{form.placeOfAssignment}</td>
            </tr>
          </tbody>
        </table>
        <p className="csf9-sheet__para">
          Interested and qualified applicants should signify their interest in writing through an application letter addressed to the head of office.
          Applicants must attach the following documents to the application letter and send these to the address below not later than {closing}.
        </p>
        <ol className="csf9-sheet__docs">
          <li>Fully accomplished Personal Data Sheet (PDS) with Work Experience Sheet and recent passport-sized or unfiltered digital picture (CS Form No. 212, Revised 2025); digitally signed or electronically signed;</li>
          <li>Hard copy or electronic copy of Performance rating in the last rating period (if applicable);</li>
          <li>Hard copy or electronic copy of proof of eligibility/rating/license; and</li>
          <li>Hard copy or electronic copy of Transcript of Records.</li>
        </ol>
        <div className="csf9-sheet__eop">
          <p>This Office highly encourages all interested and qualified applicants to apply, which include persons with disability (PWD) and members of the indigenous communities, irrespective of sexual orientation and gender identities and/or expression, civil status, religion, and political affiliation.</p>
          <p>This Office does not discriminate in the selection of employees based on the aforementioned pursuant to Equal Opportunities for Employment Principle (EOP).</p>
        </div>
        <p className="csf9-sheet__para">QUALIFIED APPLICANTS are advised to hand in or send through courier/email their application to the head of office/ human resource management office/ records office, as the case may be:</p>
        <div className="csf9-sheet__address">
          <span>{form.headName.toUpperCase()}</span>
          <span>{form.headTitle}</span>
          <span>{form.officeAddress}</span>
          <span className="is-link">{form.contact}</span>
        </div>
        <p className="csf9-sheet__final">APPLICATIONS WITH INCOMPLETE DOCUMENTS SHALL NOT BE ENTERTAINED.</p>
      </article>
    </div>
  );
};
