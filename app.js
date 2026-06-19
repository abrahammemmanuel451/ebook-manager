// E-book Manager (static-only): show bundled PDFs from /pdf via HTTP.
// No IndexedDB. Upload/clear are disabled.
// Viewing uses PDF.js. PDFs are rendered page-by-page to a single canvas.

const pdfListEl = document.getElementById('fileList');
const emptyStateEl = document.getElementById('emptyState');
const pdfInputEl = document.getElementById('pdfInput');
const clearBtnEl = document.getElementById('clearBtn');
const searchInputEl = document.getElementById('searchInput');

const readerTitleEl = document.getElementById('readerTitle');
const readerSubEl = document.getElementById('readerSub');
const viewerStatusEl = document.getElementById('viewerStatus');

const canvas = document.getElementById('pdfCanvas');
const pageCountEl = document.getElementById('pageCount');
const prevBtnEl = document.getElementById('prevBtn');
const nextBtnEl = document.getElementById('nextBtn');
const pageInputEl = document.getElementById('pageInput');
const zoomSelectEl = document.getElementById('zoomSelect');
const goToBtnEl = document.getElementById('goToBtn');

const STATE = {
  pdfs: [], // [{ id, name, url }]
  activeId: null,
  pdfDoc: null,
  activePage: 1,
  zoom: 1,
  renderTaskToken: 0,
};

function setStatus(text) {
  viewerStatusEl.textContent = text || '';
}

function normalizeFilename(name) {
  return (name || 'Untitled').replace(/\s+/g, ' ').trim();
}

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let n = bytes;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function setControlsDisabled(disabled) {
  if (pdfInputEl) pdfInputEl.disabled = disabled;
  if (clearBtnEl) clearBtnEl.disabled = disabled;
}

function renderList() {
  const q = (searchInputEl?.value || '').trim().toLowerCase();
  const filtered = q ? STATE.pdfs.filter(p => p.name.toLowerCase().includes(q)) : STATE.pdfs;

  pdfListEl.innerHTML = '';

  if (filtered.length === 0) {
    emptyStateEl.style.display = 'block';
    emptyStateEl.querySelector('.emptyState__title').textContent = q ? 'No matches' : 'No PDFs yet';
    emptyStateEl.querySelector('.emptyState__text').textContent = q ? 'Try a different search term.' : 'Add PDFs into /pdf to show them here.';
    pdfListEl.style.display = 'none';
    return;
  }

  emptyStateEl.style.display = 'none';
  pdfListEl.style.display = 'flex';

  for (const pdf of filtered) {
    const btn = document.createElement('div');
    btn.className = 'book' + (pdf.id === STATE.activeId ? ' book--active' : '');
    btn.tabIndex = 0;
    btn.setAttribute('role', 'button');
    btn.setAttribute('aria-label', `Open ${pdf.name}`);

    const title = document.createElement('div');
    title.className = 'book__title';
    title.textContent = normalizeFilename(pdf.name);

    const meta = document.createElement('div');
    meta.className = 'book__meta';
    meta.textContent = pdf.sizeBytes ? `${formatBytes(pdf.sizeBytes)} • PDF` : 'PDF';

    btn.appendChild(title);
    btn.appendChild(meta);

    btn.addEventListener('click', () => openPdf(pdf.id));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPdf(pdf.id);
      }
    });

    pdfListEl.appendChild(btn);
  }
}

function updatePagerUI() {
  const total = STATE.pdfDoc ? STATE.pdfDoc.numPages : 0;
  const page = STATE.activePage || 1;
  pageCountEl.textContent = `Page ${STATE.pdfDoc ? page : 0} / ${total}`;

  const canPrev = STATE.pdfDoc && page > 1;
  const canNext = STATE.pdfDoc && page < total;
  prevBtnEl.disabled = !canPrev;
  nextBtnEl.disabled = !canNext;
}

async function ensurePdfLoaded() {
  if (!STATE.activeId) throw new Error('No PDF selected');
  if (STATE.pdfDoc) return STATE.pdfDoc;

  const pdfMeta = STATE.pdfs.find(p => p.id === STATE.activeId);
  if (!pdfMeta) throw new Error('PDF not found');

  setStatus('Loading PDF...');

  const loadingTask = pdfjsLib.getDocument({ url: pdfMeta.url });
  STATE.pdfDoc = await loadingTask.promise;

  STATE.activePage = 1;
  pageInputEl.value = '1';
  updatePagerUI();

  setStatus('Ready');
  return STATE.pdfDoc;
}

async function renderPage(pageNumber) {
  const token = ++STATE.renderTaskToken;

  if (pageNumber < 1) pageNumber = 1;

  const pdfDoc = await ensurePdfLoaded();
  const total = pdfDoc.numPages;
  if (pageNumber > total) pageNumber = total;

  STATE.activePage = pageNumber;
  pageInputEl.value = String(pageNumber);
  updatePagerUI();

  setStatus(`Rendering page ${pageNumber}...`);

  const page = await pdfDoc.getPage(pageNumber);
  const zoom = STATE.zoom || 1;
  const viewport = page.getViewport({ scale: zoom });

  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  const ctx = canvas.getContext('2d');
  const renderTask = page.render({ canvasContext: ctx, viewport });

  await renderTask.promise;

  if (token !== STATE.renderTaskToken) return;
  setStatus('Ready');
}

async function openPdf(id) {
  STATE.activeId = id;
  STATE.pdfDoc = null;
  STATE.activePage = 1;
  STATE.renderTaskToken = 0;

  const pdfMeta = STATE.pdfs.find(p => p.id === id);
  readerTitleEl.textContent = pdfMeta ? normalizeFilename(pdfMeta.name) : 'Select a PDF';
  readerSubEl.textContent = pdfMeta ? (pdfMeta.sizeBytes ? `${formatBytes(pdfMeta.sizeBytes)} • Static` : 'Static PDF') : '';

  renderList();

  setStatus('Preparing...');
  try {
    await ensurePdfLoaded();
    await renderPage(1);
  } catch (err) {
    console.error(err);
    setStatus('Failed to load PDF.');
    readerSubEl.textContent = 'This PDF may be missing or blocked.';
  }
}

function hookEvents() {
  searchInputEl?.addEventListener('input', () => renderList());

  prevBtnEl.addEventListener('click', async () => {
    if (!STATE.pdfDoc) return;
    await renderPage((STATE.activePage || 1) - 1);
  });

  nextBtnEl.addEventListener('click', async () => {
    if (!STATE.pdfDoc) return;
    await renderPage((STATE.activePage || 1) + 1);
  });

  goToBtnEl.addEventListener('click', async () => {
    if (!STATE.pdfDoc) return;
    const val = Number(pageInputEl.value);
    if (!Number.isFinite(val)) return;
    await renderPage(val);
  });

  pageInputEl.addEventListener('keydown', async (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!STATE.pdfDoc) return;
    const val = Number(pageInputEl.value);
    if (!Number.isFinite(val)) return;
    await renderPage(val);
  });

  zoomSelectEl.addEventListener('change', async () => {
    STATE.zoom = Number(zoomSelectEl.value) || 1;
    if (STATE.pdfDoc && STATE.activeId) {
      await renderPage(STATE.activePage || 1);
    }
  });
}

async function fetchFileSize(url) {
  // Best-effort size (optional)
  try {
    const res = await fetch(url, { method: 'HEAD' });
    const len = res.headers.get('content-length');
    if (len) return Number(len);
  } catch {
    // ignore
  }
  return undefined;
}

async function init() {
  setControlsDisabled(true);

  // Configure PDF.js worker
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.2.67/pdf.worker.min.js';

  // Hardcode bundled PDFs from your /pdf folder
  // (must be accessible via HTTP: http://localhost:8080/ebook-manager/pdf/...)
  STATE.pdfs = [
    { id: 'real-ift', name: 'REAL IFT 302 Notes', url: 'pdf/REAL IFT 302 Notes.pdf' },
  ];

  // Optional: try to get content-length for nice meta text
  for (const p of STATE.pdfs) {
    p.sizeBytes = await fetchFileSize(p.url);
  }

  updatePagerUI();
  renderList();
  setStatus('Ready');

  if (STATE.pdfs.length) {
    readerTitleEl.textContent = 'Select a PDF';
    readerSubEl.textContent = 'Click a book to open the PDF.';
  }

  hookEvents();
}

init();

