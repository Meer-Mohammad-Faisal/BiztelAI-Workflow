# AI Workflow

I used Codex as the main AI-assisted development tool for this assignment.

## How AI was used

- Converted the assignment brief into a small product plan and implementation checklist.
- Chose a lightweight static architecture so the prototype could be completed and reviewed quickly.
- Generated the first version of the UI, extraction workflow, validation rules, analytics, and documentation.
- Used AI to keep the product scope practical: upload, preview, extract, review, validate, save, search, and dashboard.
- Used AI while debugging syntax and browser workflow issues.

## Prompting and debugging workflow

The useful pattern was:

1. Start from the evaluator's requirements, not from a framework choice.
2. Ask for an end-to-end prototype with realistic operational behavior.
3. Keep implementation decisions small and easy to explain.
4. Validate the running app locally.
5. Improve the reviewer experience where the flow felt unclear.

## Where AI helped most

- Translating ambiguous requirements into a coherent workflow.
- Writing the first pass of the extraction and validation rules quickly.
- Producing README and demo documentation that matches the actual app.
- Checking that the prototype covers each submission requirement.

## Where manual judgment was needed

- Deciding not to overbuild a backend for a 48-hour prototype.
- Choosing validations that make sense for a manufacturing/B2B workflow.
- Keeping the UI direct and usable rather than turning it into a marketing page.
- Making the OCR failure mode explicit with a fallback path instead of hiding it.

## Future production direction

In a production version, I would add:

- Backend ingestion service with a processing queue
- OCR provider abstraction
- LLM extraction with schema validation
- Postgres record storage
- S3-compatible document storage
- Reviewer audit logs
- Role-based access control
- Export to CSV/ERP systems
