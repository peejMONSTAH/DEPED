# Digital 201 local use

Start Docker Desktop, then double-click `Start-Digital201-Local.cmd` in the project folder. Keep its terminal open while using the application.

- Website: http://localhost:5173
- Local captured email: http://127.0.0.1:18025
- Private demo login list: `backend/.env.local-only-logins.txt`

The setup has its own PostgreSQL container, `digital201-local-db`, and persistent Docker volume, `digital201-local-postgres`. It does not use Railway or the hosted Supabase database. Uploaded documents are stored under `backend/uploads`. This launcher leaves the existing backend `.env` unchanged and prevents it from loading into the local backend process.

Five demonstration accounts are available for System Administrator, AO II, HRMO, teaching personnel, and non-teaching personnel. Their passwords are private local credentials, not production passwords. Only these demo logins skip device-code verification. Other local accounts can receive codes and setup messages in the captured email inbox. Read and accept the privacy notice yourself when prompted; setup does not fabricate consent.

Use this launcher, not plain `npm run dev`, for the isolated local setup. The latter still uses the original project configuration and may connect to production.

The local application binds only to `127.0.0.1`; it is not reachable from a phone or another computer. Existing Supabase Docker containers are left unchanged and have their own pre-existing port bindings.

To stop the application, press Ctrl+C in the launcher terminal. To stop the two added data services without deleting anything:

```cmd
docker stop digital201-local-db digital201-local-mail
```

Do not delete the PostgreSQL volume or `backend/uploads` unless you intend to remove local data. No production personnel, files, or the earlier production test accounts were copied here.

Scanned-file OCR additionally requires Tesseract and Poppler. Poppler is available in the current tool environment; Tesseract was not found on PATH during setup. Normal upload, preview, and manual entry remain available, but scanned-document extraction should not be considered verified.

AO II and HRMO remain non-teaching personnel for reporting while retaining their administrative roles. HR-direct review is enabled in this local configuration.
