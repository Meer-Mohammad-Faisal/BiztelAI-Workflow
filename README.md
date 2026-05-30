# BiztelAI AI-Powered Workflow Automation Prototype

This is a working prototype for digitizing handwritten or semi-structured manufacturing documents into structured operational records. It focuses on the reviewer workflow: upload, preview, AI/OCR extraction, confidence scoring, validation, manual correction, saved history, search, and analytics.

## What is included

- Image/PDF upload with in-browser preview
- Upload history stored locally in the browser
- Browser OCR path using Tesseract.js for image files when online
- Deterministic fallback extraction so the demo still works without OCR/network access
- Editable review form with field-level confidence scores
- Validation rules for mandatory fields, shift values, machine/work-order formats, suspicious quantities, time ranges, future dates, quantity mismatches, and duplicate work orders
- Saved reviewed records
- Search across uploads and records
- Dashboard with upload counts, validation failures, quantity totals, shift summaries, and machine summaries
- Built-in demo document for a quick walkthrough

## Quick start

```bash
cd biztelai-workflow
npm run check
npm start
```

Open:

```text
http://127.0.0.1:4173
```

No database or external backend is required for the prototype. Records are stored in `localStorage` to keep the assignment easy to run and deploy.

## How to test the main flow

1. Click **Load demo document**.
2. The app opens the sample production sheet and extracts fields into the review screen.
3. Check the confidence badges and validation queue.
4. Edit any field, for example change quantity or machine number, and see validations update.
5. Click **Save reviewed record**.
6. Open **Dashboard** to see operational summaries.
7. Open **History** to search saved records and previous uploads.

You can also upload your own image or PDF. Image OCR runs in the browser through Tesseract.js when the CDN is reachable. PDFs are previewed directly; extraction falls back to filename/schema heuristics in this prototype.

## Architecture overview

```text
Browser UI
  -> Document intake and preview
  -> OCR/fallback extraction
  -> Field confidence scoring
  -> Validation engine
  -> Review and correction form
  -> localStorage record store
  -> Search/history/dashboard views
```

The app is intentionally static because the assignment values speed, product thinking, and usability over production architecture. For a production version, I would move OCR and LLM extraction into a backend queue, store original documents in object storage, persist records in Postgres, and add user/reviewer audit logs.

## Extraction approach

The prototype uses two extraction modes:

- **OCR mode:** If the upload is an image and the browser is online, Tesseract.js reads the document text. Regex/schema extractors then map text into operational fields.
- **Fallback mode:** If OCR is unavailable, the app still creates a reviewable record using filename hints and a built-in demo transcript. This keeps demos stable and makes failure modes visible instead of breaking the flow.

The schema used here:

- Date
- Shift
- Employee number
- Operation code
- Machine number
- Work order number
- Product code
- Quantity produced
- Accepted quantity
- Rejected quantity
- Time taken in minutes
- Supervisor

## Assumptions and tradeoffs

- This is a prototype, so browser `localStorage` is used instead of a database.
- The app keeps uploaded files as data URLs in browser storage. That is acceptable for small demo documents, but production should use object storage.
- Browser OCR is useful for quick prototyping but not enough for real manufacturing accuracy. A production build should use a stronger OCR pipeline and an LLM extraction layer with human review.
- PDF OCR is not implemented in this static prototype. PDFs can be previewed, and their records can still be reviewed manually after fallback extraction.
- The UI is optimized for a plant supervisor/reviewer: fast intake, visible exceptions, editable records, and simple operational analytics.

## Deployment

This repository is ready for Vercel. The app is static, so there is no server or database to configure for the hosted demo.

### Vercel from GitHub

1. Push this project to GitHub.
2. Open Vercel and choose **Add New Project**.
3. Import the GitHub repository.
4. Set **Root Directory** to:

```text
biztelai-workflow
```

5. Use these settings:

```text
Framework Preset: Other
Build Command: npm run vercel-build
Output Directory: .
Install Command: npm install
```

6. Deploy and use the generated Vercel URL as the hosted demo URL.

### Vercel CLI

```bash
cd biztelai-workflow
npm install -g vercel
vercel
```

For production deployment:

```bash
vercel --prod
```

The included `vercel.json` keeps clean URLs enabled, serves static assets with cache headers, and rewrites app routes back to `index.html`.

## Submission notes

The repository includes:

- Complete source code
- `.env.example`
- `README.md`
- `AI_WORKFLOW.md`
- `docs/DEMO_SCRIPT.md`
- `sample-documents/shift-production-log.svg`

Before submitting, record a short video following `docs/DEMO_SCRIPT.md` and deploy the folder to a static host.
