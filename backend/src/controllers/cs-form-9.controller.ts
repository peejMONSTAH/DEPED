import { Request, Response } from 'express';
import { promises as fs } from 'fs';
import path from 'path';
import prisma from '../config/prisma';
import { sendBadRequest, sendError, sendNotFound, sendSuccess } from '../utils/response.util';
import { fillCsForm9, missingCsForm9Fields, normalizeCsForm9 } from '../utils/cs-form-9.util';
import { storeDocument, readDocument, discardUncommittedDocument } from '../services/document-storage.service';
import { isValidPersonnelDocumentFile } from '../middleware/personnel-document-upload.middleware';
import { recordAuditLog } from '../utils/audit.util';
import { logger } from '../utils/logger';

const TEMPLATE = path.join(__dirname, '..', '..', 'templates', 'CS-Form-9-Request-for-Publication.xlsm');

/** Express 4 does not catch rejected handlers; answer instead of leaving the request hanging. */
const handled = (fn: (req: Request, res: Response) => Promise<void>) => async (req: Request, res: Response): Promise<void> => {
  try { await fn(req, res); } catch (err: any) {
    logger.error({ err }, 'CS Form No. 9 request failed');
    if (res.headersSent) return;
    if (err?.statusCode === 404) sendNotFound(res, err.message);
    else sendError(res, 'The CS Form No. 9 request could not be completed. Try again.', 500);
  }
};

const loadCycle = async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const cycle = Number.isInteger(id) ? await prisma.promotionCycle.findUnique({ where: { id } }) : null;
  if (!cycle) sendNotFound(res, 'Promotion cycle not found.');
  return cycle;
};

/** GET /promotions/cycles/:id/cs-form-9 — the official CS Form No. 9 workbook, filled for this open item. */
export const downloadCsForm9 = handled(async (req, res) => {
  const cycle = await loadCycle(req, res);
  if (!cycle) return;
  const form = normalizeCsForm9((cycle.rulesConfigurationJson as Record<string, any> | null)?.csForm9);
  if (!form) { sendBadRequest(res, 'This open item has no CS Form No. 9 details yet. Add them on the cycle first.', 'CS_FORM_9_MISSING'); return; }
  const missing = missingCsForm9Fields(form);
  if (missing.length) { sendBadRequest(res, `CS Form No. 9 still needs: ${missing.join(', ')}.`, 'CS_FORM_9_INCOMPLETE'); return; }

  const workbook = fillCsForm9(await fs.readFile(TEMPLATE), form, cycle.endDate, cycle.startDate);
  const name = `CS-Form-9-${form.itemNumber || cycle.id}`.replace(/[^a-zA-Z0-9_.-]/g, '_');
  res.type('application/vnd.ms-excel.sheet.macroEnabled.12');
  res.setHeader('Content-Disposition', `attachment; filename="${name}.xlsm"`);
  res.send(workbook);
});

/** PUT /promotions/cycles/:id/cs-form-9 — save or correct the form details on an existing cycle. */
export const saveCsForm9 = handled(async (req, res) => {
  const cycle = await loadCycle(req, res);
  if (!cycle) return;
  const form = normalizeCsForm9(req.body);
  if (!form) { sendBadRequest(res, 'Enter the CS Form No. 9 details.'); return; }
  const rules = { ...((cycle.rulesConfigurationJson as Record<string, any>) || {}), csForm9: { ...form } as Record<string, string> };
  await prisma.promotionCycle.update({ where: { id: cycle.id }, data: { rulesConfigurationJson: rules } });
  sendSuccess(res, { csForm9: form, missing: missingCsForm9Fields(form) }, 'CS Form No. 9 details saved.');
});

/** POST /promotions/cycles/:id/posting — attach the signed, published form (PDF, PNG or JPG). Replaces any earlier one. */
export const uploadPosting = handled(async (req, res) => {
  const file = req.file;
  if (!isValidPersonnelDocumentFile(file)) { sendBadRequest(res, 'Attach a PDF, PNG or JPG of the published form, up to 10 MB.'); return; }
  const cycle = await loadCycle(req, res);
  if (!cycle) return;
  const rules = (cycle.rulesConfigurationJson as Record<string, any>) || {};
  const previous = rules.postingFile?.key as string | undefined;
  const key = await storeDocument(file.buffer, file.mimetype, `postings/${cycle.id}`);
  const postingFile = { key, mimeType: file.mimetype, fileName: file.originalname.slice(0, 200), uploadedAt: new Date().toISOString() };
  try {
    await prisma.promotionCycle.update({ where: { id: cycle.id }, data: { rulesConfigurationJson: { ...rules, postingFile } } });
  } catch (err) {
    await discardUncommittedDocument(key);
    throw err;
  }
  if (previous) discardUncommittedDocument(previous).catch(err => logger.warn({ err }, 'Could not remove the replaced posting file'));
  if (req.user?.userId) {
    recordAuditLog({
      userId: req.user.userId, action: 'PROMOTION_POSTING_ATTACHED', entityType: 'PromotionCycle', entityId: cycle.id,
      details: { fileName: postingFile.fileName }, ipAddress: req.ip || null, userAgent: (req.headers['user-agent'] as string) || null, status: 'SUCCESS',
    }).catch(err => logger.error({ err }, 'Failed to log posting upload'));
  }
  const { key: _key, ...visible } = postingFile;
  sendSuccess(res, { postingFile: visible }, 'Published form attached.');
});

/** GET /promotions/cycles/:id/posting — the attached published form, for anyone who can see open items. */
export const viewPosting = handled(async (req, res) => {
  const cycle = await loadCycle(req, res);
  if (!cycle) return;
  const posting = (cycle.rulesConfigurationJson as Record<string, any> | null)?.postingFile;
  if (!posting?.key) { sendNotFound(res, 'No published form is attached to this open item.'); return; }
  const bytes = await readDocument(posting.key);
  res.type(posting.mimeType || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${String(posting.fileName || 'posting').replace(/[^a-zA-Z0-9_.-]/g, '_')}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(bytes);
});
