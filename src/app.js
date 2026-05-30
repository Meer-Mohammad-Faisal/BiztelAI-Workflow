const STORAGE_KEY = "biztelaiWorkflowState.v1";

const fields = [
  { key: "date", label: "Date", type: "date", mandatory: true },
  { key: "shift", label: "Shift", type: "select", mandatory: true, options: ["A", "B", "C", "Day", "Night"] },
  { key: "employeeNumber", label: "Employee number", type: "text", mandatory: true },
  { key: "operationCode", label: "Operation code", type: "text", mandatory: true },
  { key: "machineNumber", label: "Machine number", type: "text", mandatory: true },
  { key: "workOrderNumber", label: "Work order number", type: "text", mandatory: true },
  { key: "productCode", label: "Product code", type: "text", mandatory: false },
  { key: "quantityProduced", label: "Quantity produced", type: "number", mandatory: true },
  { key: "acceptedQuantity", label: "Accepted quantity", type: "number", mandatory: false },
  { key: "rejectedQuantity", label: "Rejected quantity", type: "number", mandatory: false },
  { key: "timeTakenMinutes", label: "Time taken, minutes", type: "number", mandatory: true },
  { key: "supervisor", label: "Supervisor", type: "text", mandatory: false }
];

const demoRecord = {
  date: "2026-05-28",
  shift: "B",
  employeeNumber: "EMP-1048",
  operationCode: "OP-220",
  machineNumber: "M-014",
  workOrderNumber: "WO-78219",
  productCode: "PRD-AX41",
  quantityProduced: "860",
  acceptedQuantity: "842",
  rejectedQuantity: "18",
  timeTakenMinutes: "455",
  supervisor: "R. Sharma"
};

let state = loadState();
let activeUploadId = null;
let activeExtraction = null;
let currentView = "intake";

const elements = {
  navItems: document.querySelectorAll(".nav-item"),
  views: {
    intake: document.querySelector("#intakeView"),
    review: document.querySelector("#reviewView"),
    history: document.querySelector("#historyView"),
    dashboard: document.querySelector("#dashboardView")
  },
  fileInput: document.querySelector("#fileInput"),
  dropZone: document.querySelector("#dropZone"),
  uploadMeta: document.querySelector("#uploadMeta"),
  previewBox: document.querySelector("#previewBox"),
  previewName: document.querySelector("#previewName"),
  extractState: document.querySelector("#extractState"),
  loadDemoBtn: document.querySelector("#loadDemoBtn"),
  saveRecordBtn: document.querySelector("#saveRecordBtn"),
  reviewForm: document.querySelector("#reviewForm"),
  exceptionList: document.querySelector("#exceptionList"),
  overallConfidence: document.querySelector("#overallConfidence"),
  searchInput: document.querySelector("#searchInput"),
  recordList: document.querySelector("#recordList"),
  uploadList: document.querySelector("#uploadList"),
  metricGrid: document.querySelector("#metricGrid"),
  shiftSummary: document.querySelector("#shiftSummary"),
  machineSummary: document.querySelector("#machineSummary"),
  exceptionSummary: document.querySelector("#exceptionSummary")
};

init();

function init() {
  elements.navItems.forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });

  elements.fileInput.addEventListener("change", (event) => handleFiles([...event.target.files]));
  elements.dropZone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.dropZone.classList.add("dragging");
  });
  elements.dropZone.addEventListener("dragleave", () => elements.dropZone.classList.remove("dragging"));
  elements.dropZone.addEventListener("drop", (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("dragging");
    handleFiles([...event.dataTransfer.files]);
  });

  elements.loadDemoBtn.addEventListener("click", loadDemoDocument);
  elements.saveRecordBtn.addEventListener("click", saveReviewedRecord);
  elements.reviewForm.addEventListener("change", handleReviewEdit);
  elements.searchInput.addEventListener("input", renderHistory);

  renderAll();
}

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { uploads: [], records: [] };
  } catch {
    return { uploads: [], records: [] };
  }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function setView(view) {
  currentView = view;
  elements.navItems.forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  Object.entries(elements.views).forEach(([key, section]) => section.classList.toggle("active", key === view));
}

async function handleFiles(files) {
  const allowed = files.filter((file) => file.type.startsWith("image/") || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
  if (!allowed.length) {
    elements.uploadMeta.textContent = "No supported files selected.";
    return;
  }

  for (const file of allowed) {
    const dataUrl = await readFileAsDataUrl(file);
    const upload = {
      id: crypto.randomUUID(),
      name: file.name,
      type: file.type || inferMime(file.name),
      size: file.size,
      createdAt: new Date().toISOString(),
      status: "Uploaded",
      dataUrl
    };
    state.uploads.unshift(upload);
    activeUploadId = upload.id;
    previewUpload(upload);
    persist();
    await extractUpload(upload);
  }

  elements.uploadMeta.textContent = `${allowed.length} file${allowed.length > 1 ? "s" : ""} added to history.`;
  renderAll();
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function inferMime(name) {
  return name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/*";
}

async function loadDemoDocument() {
  const response = await fetch("./sample-documents/shift-production-log.svg");
  const blob = await response.blob();
  const file = new File([blob], "shift-production-log-demo.svg", { type: "image/svg+xml" });
  await handleFiles([file]);
}

function previewUpload(upload) {
  activeUploadId = upload.id;
  elements.previewName.textContent = upload.name;
  elements.previewBox.innerHTML = "";

  if (upload.type === "application/pdf") {
    const embed = document.createElement("embed");
    embed.src = upload.dataUrl;
    embed.type = "application/pdf";
    elements.previewBox.appendChild(embed);
  } else {
    const image = document.createElement("img");
    image.src = upload.dataUrl;
    image.alt = upload.name;
    elements.previewBox.appendChild(image);
  }
}

async function extractUpload(upload) {
  elements.extractState.textContent = "Extracting fields...";
  upload.status = "Extracting";
  persist();
  renderHistory();

  const text = await readTextFromDocument(upload);
  const extraction = buildExtraction(upload, text);
  const validation = validateRecord(extraction.values, upload.id);

  activeExtraction = {
    uploadId: upload.id,
    values: extraction.values,
    confidence: extraction.confidence,
    rawText: text,
    validation,
    extractedAt: new Date().toISOString()
  };

  upload.status = validation.blockers.length ? "Needs review" : "Ready to save";
  upload.extractedValues = activeExtraction.values;
  upload.validationCount = validation.issues.length;
  persist();
  renderReview();
  renderAll();
  setView("review");
}

async function readTextFromDocument(upload) {
  const isImage = upload.type.startsWith("image/") && !upload.type.includes("svg");
  const canUseTesseract = isImage && window.Tesseract && navigator.onLine;

  if (canUseTesseract) {
    try {
      const result = await window.Tesseract.recognize(upload.dataUrl, "eng", {
        logger: (event) => {
          if (event.status === "recognizing text") {
            elements.extractState.textContent = `OCR ${Math.round(event.progress * 100)}%`;
          }
        }
      });
      return result.data.text || "";
    } catch (error) {
      console.warn("OCR failed, falling back to filename/demo extraction", error);
    }
  }

  if (upload.name.includes("demo")) {
    return [
      "Date: 28-05-2026",
      "Shift: B",
      "Employee No: EMP-1048",
      "Operation Code: OP-220",
      "Machine: M-014",
      "Work Order: WO-78219",
      "Product: PRD-AX41",
      "Qty Produced: 860",
      "Accepted: 842",
      "Rejected: 18",
      "Time Taken: 455 minutes",
      "Supervisor: R. Sharma"
    ].join("\n");
  }

  return upload.name.replace(/[_-]+/g, " ");
}

function buildExtraction(upload, rawText) {
  const text = normalizeText(rawText);
  const values = {};
  const confidence = {};

  const extractors = {
    date: () => parseDate(match(text, /(date|dt)\s*[:#-]?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})/i, 2)),
    shift: () => cleanShift(match(text, /(shift)\s*[:#-]?\s*(a|b|c|day|night)/i, 2)),
    employeeNumber: () => normalizeCode(match(text, /(employee|emp|operator)\s*(no|number|id)?\s*[:#-]?\s*([a-z]{2,5}[- ]?\d{3,6}|\d{3,6})/i, 3), "EMP"),
    operationCode: () => normalizeCode(match(text, /(operation|opn|op)\s*(code)?\s*[:#-]?\s*([a-z]{2,4}[- ]?\d{2,5})/i, 3), "OP"),
    machineNumber: () => normalizeCode(match(text, /(machine|m\/c|mc)\s*(no|number)?\s*[:#-]?\s*([a-z]{1,3}[- ]?\d{2,5})/i, 3), "M"),
    workOrderNumber: () => normalizeCode(match(text, /(work\s*order|wo|job)\s*(no|number)?\s*[:#-]?\s*([a-z]{2,4}[- ]?\d{3,8})/i, 3), "WO"),
    productCode: () => normalizeCode(match(text, /(product|part|item)\s*(code)?\s*[:#-]?\s*([a-z]{2,5}[- ]?[a-z0-9]{2,8})/i, 3), "PRD"),
    quantityProduced: () => match(text, /(qty|quantity|produced|output)\s*(produced)?\s*[:#-]?\s*(\d{1,6})/i, 3),
    acceptedQuantity: () => match(text, /(accepted|ok|good)\s*[:#-]?\s*(\d{1,6})/i, 2),
    rejectedQuantity: () => match(text, /(rejected|reject|scrap)\s*[:#-]?\s*(\d{1,6})/i, 2),
    timeTakenMinutes: () => match(text, /(time|duration|taken)\s*(taken)?\s*[:#-]?\s*(\d{1,4})\s*(min|mins|minutes)?/i, 3),
    supervisor: () => match(rawText, /(supervisor|checked by|approved by)\s*[:#-]?\s*([a-z][a-z.\s]{2,30})/i, 2)
  };

  for (const field of fields) {
    const extracted = extractors[field.key]();
    values[field.key] = extracted || inferFromFilename(upload.name, field.key) || "";
    confidence[field.key] = scoreConfidence(field.key, values[field.key], rawText, upload.name);
  }

  if (upload.name.includes("demo")) {
    Object.assign(values, demoRecord);
    fields.forEach((field) => {
      confidence[field.key] = ["supervisor", "productCode"].includes(field.key) ? 0.82 : 0.93;
    });
  }

  return { values, confidence };
}

function normalizeText(text) {
  return String(text || "")
    .replace(/[|]/g, "I")
    .replace(/\s+/g, " ")
    .trim();
}

function match(text, regex, groupIndex) {
  const found = text.match(regex);
  return found ? String(found[groupIndex] || "").trim() : "";
}

function parseDate(value) {
  if (!value) return "";
  const parts = value.replace(/[.]/g, "-").split("-");
  if (parts[0].length === 4) return value.replace(/[.]/g, "-");
  const [day, month, year] = parts;
  const normalizedYear = year.length === 2 ? `20${year}` : year;
  return `${normalizedYear}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function cleanShift(value) {
  if (!value) return "";
  const shift = value.trim().toLowerCase();
  if (shift === "day") return "Day";
  if (shift === "night") return "Night";
  return shift.toUpperCase();
}

function normalizeCode(value, prefix) {
  if (!value) return "";
  let code = value.toUpperCase().replace(/\s+/g, "-").replace(/[^A-Z0-9-]/g, "");
  if (/^\d+$/.test(code)) code = `${prefix}-${code}`;
  code = code.replace(/^([A-Z]+)(\d)/, "$1-$2");
  return code;
}

function inferFromFilename(name, key) {
  const cleaned = name.toUpperCase();
  const patterns = {
    workOrderNumber: /(WO[-_ ]?\d{3,8})/,
    machineNumber: /(M[-_ ]?\d{2,5})/,
    employeeNumber: /(EMP[-_ ]?\d{3,6})/,
    operationCode: /(OP[-_ ]?\d{2,5})/
  };
  const found = patterns[key] ? cleaned.match(patterns[key]) : null;
  return found ? found[1].replace(/[_ ]/g, "-") : "";
}

function scoreConfidence(key, value, rawText, fileName) {
  if (!value) return 0.18;
  const directMention = normalizeText(rawText).toLowerCase().includes(String(value).toLowerCase());
  if (directMention) return 0.88;
  if (inferFromFilename(fileName, key)) return 0.64;
  if (["quantityProduced", "timeTakenMinutes"].includes(key) && Number(value) > 0) return 0.72;
  return 0.54;
}

function validateRecord(record, uploadId) {
  const issues = [];
  const blockers = [];
  const add = (field, message, severity = "warning", type = "Validation") => {
    const issue = { field, message, severity, type };
    issues.push(issue);
    if (severity === "blocker") blockers.push(issue);
  };

  fields.filter((field) => field.mandatory).forEach((field) => {
    if (!String(record[field.key] || "").trim()) add(field.key, `${field.label} is mandatory.`, "blocker", "Missing field");
  });

  if (record.shift && !["A", "B", "C", "Day", "Night"].includes(record.shift)) {
    add("shift", "Shift must be A, B, C, Day, or Night.", "blocker", "Invalid value");
  }

  if (record.machineNumber && !/^M-\d{2,5}$/i.test(record.machineNumber)) {
    add("machineNumber", "Machine number should look like M-014.", "warning", "Format check");
  }

  if (record.operationCode && !/^OP-\d{2,5}$/i.test(record.operationCode)) {
    add("operationCode", "Operation code should look like OP-220.", "warning", "Format check");
  }

  if (record.workOrderNumber && !/^WO-\d{3,8}$/i.test(record.workOrderNumber)) {
    add("workOrderNumber", "Work order should look like WO-78219.", "warning", "Format check");
  }

  const produced = Number(record.quantityProduced);
  const accepted = Number(record.acceptedQuantity);
  const rejected = Number(record.rejectedQuantity);
  const minutes = Number(record.timeTakenMinutes);

  if (record.quantityProduced && (produced <= 0 || produced > 5000)) {
    add("quantityProduced", "Produced quantity is outside the expected 1-5000 range.", "blocker", "Suspicious quantity");
  }

  if (record.timeTakenMinutes && (minutes <= 0 || minutes > 720)) {
    add("timeTakenMinutes", "Time taken should be between 1 and 720 minutes.", "warning", "Suspicious time");
  }

  if (record.acceptedQuantity && accepted > produced) {
    add("acceptedQuantity", "Accepted quantity cannot exceed produced quantity.", "blocker", "Quantity mismatch");
  }

  if (record.rejectedQuantity && rejected > produced) {
    add("rejectedQuantity", "Rejected quantity cannot exceed produced quantity.", "blocker", "Quantity mismatch");
  }

  if (record.acceptedQuantity && record.rejectedQuantity && produced && accepted + rejected !== produced) {
    add("rejectedQuantity", "Accepted plus rejected quantity does not match produced quantity.", "warning", "Quantity mismatch");
  }

  if (record.date && new Date(record.date) > new Date()) {
    add("date", "Production date is in the future.", "blocker", "Date check");
  }

  const duplicate = state.records.find((saved) => saved.values.workOrderNumber === record.workOrderNumber && saved.uploadId !== uploadId);
  if (duplicate && record.workOrderNumber) {
    add("workOrderNumber", "This work order already exists in saved records.", "warning", "Duplicate work order");
  }

  return { issues, blockers };
}

function renderReview() {
  if (!activeExtraction) {
    elements.reviewForm.innerHTML = '<p class="empty-state">Upload a document to start review.</p>';
    elements.exceptionList.innerHTML = '<p class="empty-state">No validation checks yet.</p>';
    elements.overallConfidence.textContent = "No extraction yet";
    elements.saveRecordBtn.disabled = true;
    return;
  }

  elements.reviewForm.innerHTML = fields.map((field) => renderField(field)).join("");
  renderExceptions();
  updateOverallConfidence();
  elements.saveRecordBtn.disabled = false;
}

function renderField(field) {
  const value = activeExtraction.values[field.key] || "";
  const issue = activeExtraction.validation.issues.find((item) => item.field === field.key);
  const confidence = activeExtraction.confidence[field.key] || 0;
  const confidenceClass = confidence >= 0.78 ? "high" : confidence >= 0.55 ? "medium" : "low";
  const cardClass = issue?.severity === "blocker" ? "invalid" : confidence < 0.7 || issue ? "needs-review" : "";
  const control = field.type === "select"
    ? `<select name="${field.key}">${["", ...field.options].map((option) => `<option value="${option}" ${option === value ? "selected" : ""}>${option || "Select"}</option>`).join("")}</select>`
    : `<input name="${field.key}" type="${field.type}" value="${escapeHtml(value)}" ${field.type === "number" ? "min=\"0\"" : ""} />`;

  return `
    <div class="field-card ${cardClass}">
      <label>
        <span>${field.label}${field.mandatory ? " *" : ""}</span>
        <span class="confidence ${confidenceClass}">${Math.round(confidence * 100)}%</span>
      </label>
      ${control}
      <div class="field-help">${issue ? escapeHtml(issue.message) : confidence < 0.7 ? "Low confidence. Please verify against the document." : "Looks consistent."}</div>
    </div>
  `;
}

function renderExceptions() {
  const issues = activeExtraction?.validation.issues || [];
  elements.exceptionList.innerHTML = issues.length
    ? issues.map((issue) => `<div class="exception-item ${issue.severity === "blocker" ? "blocker" : ""}"><strong>${escapeHtml(issue.type)}</strong><br>${escapeHtml(issue.message)}</div>`).join("")
    : '<p class="empty-state">No exceptions detected. This record can be saved after review.</p>';
}

function updateOverallConfidence() {
  const values = Object.values(activeExtraction.confidence);
  const average = values.reduce((sum, score) => sum + score, 0) / Math.max(values.length, 1);
  const issueCount = activeExtraction.validation.issues.length;
  elements.overallConfidence.textContent = `${Math.round(average * 100)}% average confidence · ${issueCount} exception${issueCount === 1 ? "" : "s"}`;
}

function handleReviewEdit(event) {
  if (!activeExtraction || !event.target.name) return;
  activeExtraction.values[event.target.name] = event.target.value;
  activeExtraction.confidence[event.target.name] = Math.max(activeExtraction.confidence[event.target.name] || 0, 0.76);
  activeExtraction.validation = validateRecord(activeExtraction.values, activeExtraction.uploadId);
  renderReview();
}

function saveReviewedRecord() {
  if (!activeExtraction) return;
  activeExtraction.validation = validateRecord(activeExtraction.values, activeExtraction.uploadId);
  const upload = state.uploads.find((item) => item.id === activeExtraction.uploadId);
  const existingIndex = state.records.findIndex((item) => item.uploadId === activeExtraction.uploadId);
  const saved = {
    id: existingIndex >= 0 ? state.records[existingIndex].id : crypto.randomUUID(),
    uploadId: activeExtraction.uploadId,
    fileName: upload?.name || "Unknown document",
    values: { ...activeExtraction.values },
    confidence: { ...activeExtraction.confidence },
    validation: activeExtraction.validation,
    reviewedAt: new Date().toISOString()
  };

  if (existingIndex >= 0) state.records[existingIndex] = saved;
  else state.records.unshift(saved);
  if (upload) upload.status = "Saved";

  persist();
  renderAll();
  setView("dashboard");
}

function renderAll() {
  renderReview();
  renderHistory();
  renderDashboard();
  const activeUpload = state.uploads.find((item) => item.id === activeUploadId);
  if (activeUpload) previewUpload(activeUpload);
  elements.extractState.textContent = activeExtraction ? "Extraction ready for review" : "Waiting for document";
}

function renderHistory() {
  const query = (elements.searchInput.value || "").trim().toLowerCase();
  const records = state.records.filter((record) => searchableRecord(record).includes(query));
  const uploads = state.uploads.filter((upload) => `${upload.name} ${upload.status}`.toLowerCase().includes(query));

  elements.recordList.innerHTML = records.length ? records.map(renderRecordCard).join("") : '<p class="empty-state">No saved records match this search.</p>';
  elements.uploadList.innerHTML = uploads.length ? uploads.map(renderUploadCard).join("") : '<p class="empty-state">No uploads match this search.</p>';

  document.querySelectorAll("[data-open-upload]").forEach((button) => {
    button.addEventListener("click", () => openUpload(button.dataset.openUpload));
  });
  document.querySelectorAll("[data-open-record]").forEach((button) => {
    button.addEventListener("click", () => openRecord(button.dataset.openRecord));
  });
}

function searchableRecord(record) {
  return `${record.fileName} ${Object.values(record.values).join(" ")} ${record.validation.issues.map((issue) => issue.type).join(" ")}`.toLowerCase();
}

function renderRecordCard(record) {
  const value = record.values;
  const issueCount = record.validation.issues.length;
  return `
    <article class="record-card">
      <header>
        <div>
          <strong>${escapeHtml(value.workOrderNumber || "Unnumbered work order")}</strong>
          <small>${escapeHtml(record.fileName)} · ${formatDateTime(record.reviewedAt)}</small>
        </div>
        <button class="mini-button" type="button" data-open-record="${record.id}">Open</button>
      </header>
      <p>${escapeHtml(value.shift || "-")} shift · ${escapeHtml(value.machineNumber || "-")} · Qty ${escapeHtml(value.quantityProduced || "0")} · ${issueCount} exception${issueCount === 1 ? "" : "s"}</p>
    </article>
  `;
}

function renderUploadCard(upload) {
  return `
    <article class="record-card">
      <header>
        <div>
          <strong>${escapeHtml(upload.name)}</strong>
          <small>${formatBytes(upload.size)} · ${formatDateTime(upload.createdAt)}</small>
        </div>
        <button class="mini-button" type="button" data-open-upload="${upload.id}">Preview</button>
      </header>
      <p>Status: ${escapeHtml(upload.status)}${upload.validationCount ? ` · ${upload.validationCount} validation flag${upload.validationCount === 1 ? "" : "s"}` : ""}</p>
    </article>
  `;
}

function openUpload(id) {
  const upload = state.uploads.find((item) => item.id === id);
  if (!upload) return;
  previewUpload(upload);
  setView("intake");
}

function openRecord(id) {
  const record = state.records.find((item) => item.id === id);
  if (!record) return;
  activeExtraction = {
    uploadId: record.uploadId,
    values: { ...record.values },
    confidence: { ...record.confidence },
    validation: validateRecord(record.values, record.uploadId),
    extractedAt: record.reviewedAt
  };
  const upload = state.uploads.find((item) => item.id === record.uploadId);
  if (upload) previewUpload(upload);
  renderReview();
  setView("review");
}

function renderDashboard() {
  const uploads = state.uploads.length;
  const records = state.records.length;
  const failures = state.records.reduce((sum, record) => sum + record.validation.issues.length, 0);
  const totalQuantity = state.records.reduce((sum, record) => sum + Number(record.values.quantityProduced || 0), 0);
  const averageConfidence = state.records.reduce((sum, record) => {
    const scores = Object.values(record.confidence);
    return sum + scores.reduce((inner, score) => inner + score, 0) / Math.max(scores.length, 1);
  }, 0) / Math.max(records, 1);

  const metrics = [
    ["Total uploads", uploads],
    ["Reviewed records", records],
    ["Validation failures", failures],
    ["Total quantity", totalQuantity],
    ["Avg confidence", `${Math.round(averageConfidence * 100)}%`]
  ];

  elements.metricGrid.innerHTML = metrics.map(([label, value]) => `<article class="metric-card"><span>${label}</span><strong>${value}</strong></article>`).join("");
  renderSummary(elements.shiftSummary, summarizeBy("shift"), "Qty");
  renderSummary(elements.machineSummary, summarizeBy("machineNumber"), "Qty");
  renderExceptionSummary();
}

function summarizeBy(key) {
  const summary = {};
  state.records.forEach((record) => {
    const label = record.values[key] || "Unknown";
    if (!summary[label]) summary[label] = { count: 0, quantity: 0 };
    summary[label].count += 1;
    summary[label].quantity += Number(record.values.quantityProduced || 0);
  });
  return Object.entries(summary).sort((a, b) => b[1].quantity - a[1].quantity);
}

function renderSummary(container, rows, valueLabel) {
  if (!rows.length) {
    container.innerHTML = '<p class="empty-state">No reviewed records yet.</p>';
    return;
  }
  const max = Math.max(...rows.map(([, item]) => item.quantity), 1);
  container.innerHTML = rows.map(([label, item]) => `
    <div class="summary-row">
      <strong>${escapeHtml(label)}</strong>
      <span>${item.count} record${item.count === 1 ? "" : "s"}</span>
      <span>${valueLabel} ${item.quantity}</span>
      <div class="bar" aria-hidden="true"><span style="width: ${Math.max(8, (item.quantity / max) * 100)}%"></span></div>
    </div>
  `).join("");
}

function renderExceptionSummary() {
  const counts = {};
  state.records.forEach((record) => {
    record.validation.issues.forEach((issue) => {
      counts[issue.type] = (counts[issue.type] || 0) + 1;
    });
  });
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  if (!rows.length) {
    elements.exceptionSummary.innerHTML = '<p class="empty-state">No exceptions in saved records.</p>';
    return;
  }
  const max = Math.max(...rows.map(([, count]) => count), 1);
  elements.exceptionSummary.innerHTML = rows.map(([label, count]) => `
    <div class="summary-row">
      <strong>${escapeHtml(label)}</strong>
      <span>${count} flag${count === 1 ? "" : "s"}</span>
      <span></span>
      <div class="bar" aria-hidden="true"><span style="width: ${Math.max(8, (count / max) * 100)}%"></span></div>
    </div>
  `).join("");
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB"];
  let size = bytes;
  let unit = 0;
  while (size > 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}
