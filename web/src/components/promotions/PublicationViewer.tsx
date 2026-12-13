import React, { useState } from 'react';
import { AppDialog } from '../common/AppDialog';
import { DocumentViewerModal } from '../common/DocumentViewerModal';
import { CsForm9Sheet } from './CsForm9Sheet';
import { CsForm9, PostingFile, downloadCsForm9, postingUrl } from './csForm9';

interface Props {
  cycleId: number;
  form: CsForm9;
  deadline?: string | null;
  signedCopy?: PostingFile | null;
  /** HR and AO II can download the .xlsm for the CSC; personnel only read. */
  canDownload?: boolean;
  onClose: () => void;
}

/** An open item's publication, shown as CS Form No. 9, with the signed copy when HR attached one. */
export const PublicationViewer: React.FC<Props> = ({ cycleId, form, deadline, signedCopy, canDownload, onClose }) => {
  const [viewingCopy, setViewingCopy] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const download = async () => { setBusy(true); setError((await downloadCsForm9(cycleId, form.itemNumber)) || ''); setBusy(false); };
  return (
    <>
      <AppDialog
        kicker="Publication · CS Form No. 9"
        title={form.positionTitle || 'Vacant position'}
        size="xl"
        onClose={onClose}
        footer={<>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
          {signedCopy && <button type="button" className="btn btn-secondary" onClick={() => setViewingCopy(true)}>View signed copy</button>}
          {canDownload && <button type="button" className="btn btn-primary" onClick={download} disabled={busy}>{busy ? 'Preparing…' : 'Download Excel (.xlsm)'}</button>}
        </>}
      >
        {error && <p className="app-dialog__note is-warn" role="alert">{error}</p>}
        <CsForm9Sheet form={form} deadline={deadline} />
      </AppDialog>
      {viewingCopy && signedCopy && (
        <DocumentViewerModal isOpen title={`Signed copy · ${form.positionTitle}`} fileUrl={postingUrl(cycleId)}
          mimeType={signedCopy.mimeType} fileName={signedCopy.fileName} downloadFileName={signedCopy.fileName} onClose={() => setViewingCopy(false)} />
      )}
    </>
  );
};
