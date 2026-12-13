import React, { useState } from 'react';
import apiClient from '../../api/client';
import { AppDialog } from '../common/AppDialog';
import { PublicationViewer } from './PublicationViewer';
import { CsForm9Fields } from './CsForm9Fields';
import { CsForm9, PostingFile, attachPosting, csForm9ForItem, downloadCsForm9, emptyCsForm9, missingCsForm9, rememberSignatory } from './csForm9';

interface Props {
  cycle: { id: number; name?: string; endDate?: string; rulesConfigurationJson?: Record<string, any> | null };
  /** HRMO edits and attaches; AO II only downloads and views. */
  canEdit: boolean;
  onClose: () => void;
  /** The cycle's rules after a save or attachment, so the page can show them without reloading. */
  onSaved: (rules: Record<string, any>) => void;
}

/** The open item's publication (CS Form No. 9): its details, the form applicants read, the CSC workbook, and an optional signed copy. */
export const CsForm9Dialog: React.FC<Props> = ({ cycle, canEdit, onClose, onSaved }) => {
  const rules = cycle.rulesConfigurationJson || {};
  const [form, setForm] = useState<CsForm9>(() => (rules.csForm9
    ? { ...emptyCsForm9(), ...rules.csForm9 }
    : csForm9ForItem({ positionTitle: rules.targetPosition, itemNumber: rules.plantillaItemNumber, department: rules.school, district: rules.district })));
  const [posting, setPosting] = useState<PostingFile | null>(rules.postingFile ? { mimeType: rules.postingFile.mimeType, fileName: rules.postingFile.fileName, uploadedAt: rules.postingFile.uploadedAt } : null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<'' | 'save' | 'download'>('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewing, setViewing] = useState(false);
  const saved = !!rules.csForm9;
  const missing = missingCsForm9(form);

  const save = async (): Promise<boolean> => {
    setBusy('save'); setError(''); setNotice('');
    try {
      const data = (await apiClient.put(`/promotions/cycles/${cycle.id}/cs-form-9`, form)).data.data;
      let next: Record<string, any> = { ...rules, csForm9: data.csForm9 };
      rememberSignatory(form);
      if (file) {
        const attached = await attachPosting(cycle.id, file);
        setPosting(attached); setFile(null);
        next = { ...next, postingFile: attached };
      }
      onSaved(next);
      setNotice(file ? 'Saved, and the signed copy is attached.' : 'Saved.');
      return true;
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'CS Form No. 9 could not be saved.');
      return false;
    } finally { setBusy(''); }
  };

  const download = async () => {
    setError(''); setNotice('');
    if (canEdit && !(await save())) return;
    setBusy('download');
    const problem = await downloadCsForm9(cycle.id, form.itemNumber);
    setBusy('');
    if (problem) setError(problem);
  };

  return (
    <>
      <AppDialog
        kicker="CS Form No. 9 · Revised 2025"
        title="Publication"
        size="lg"
        onClose={onClose}
        closeButton={canEdit}
        footer={<>
          <button type="button" className="btn btn-secondary" onClick={() => setViewing(true)} disabled={missing.length > 0}
            title={missing.length ? `Still needed: ${missing.join(', ')}` : undefined}>Preview</button>
          <button type="button" className="btn btn-secondary" onClick={download} disabled={!!busy || missing.length > 0}
            title={missing.length ? `Still needed: ${missing.join(', ')}` : undefined}>
            {busy === 'download' ? 'Preparing…' : 'Download Excel (.xlsm)'}
          </button>
          {canEdit
            ? <button type="button" className="btn btn-primary" onClick={() => void save()} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save'}</button>
            : <button type="button" className="btn btn-primary" onClick={onClose}>Close</button>}
        </>}
      >
        {!saved && !canEdit && <p className="app-dialog__note is-warn">HR has not entered the CS Form No. 9 details for this open item yet.</p>}
        {missing.length > 0 && canEdit && <p className="app-dialog__note is-warn">To download the form, fill in: {missing.join(', ')}.</p>}
        {error && <p className="app-dialog__note is-warn" role="alert">{error}</p>}
        {notice && <p className="app-dialog__note" role="status">{notice}</p>}
        {canEdit
          ? <CsForm9Fields value={form} onChange={setForm} file={file} onFile={setFile} attachedName={posting?.fileName} />
          : <p className="app-dialog__muted">The Excel file is the official CSC workbook, filled with this open item&apos;s details, ready to submit to the CSC Field Office.</p>}
      </AppDialog>
      {viewing && (
        <PublicationViewer cycleId={cycle.id} form={form} deadline={cycle.endDate} signedCopy={posting} canDownload={saved} onClose={() => setViewing(false)} />
      )}
    </>
  );
};
