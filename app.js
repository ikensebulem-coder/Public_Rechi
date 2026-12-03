const API_URL = 'https://script.google.com/macros/s/AKfycbzLkQUD-J9y-Z_PABfyjbqV9CJr1oXzLNvx3XEtCNYvKRcGLYvpptkaKkJVkBUoAeGMRQ/exec';
const STORAGE_KEY = 'sunday_schedule_data_clean_v1';
const NOTES_KEY = 'notes_banner_v3';
const DEFAULT_NOTES_TEXT = 'Неиспользуемые речи после 01.09.26: № 84, 85, 87, 92, 94, 97, 105, 106, 109, 117, 119, 120, 124, 126, 139, 141, 144, 145, 148, 149, 151, 154, 155, 157, 158, 163, 164, 165, 167, 168.';
const COL_HEADERS = ['ВС', 'Речь', 'П', 'Кто', 'Илл.'];

let isEditEnabled = false, showArchive = false, futureWeeksLimit = 26, isAppendingRows = false;
let currentBaseSundayKey = '';
let store = { cells: {} };
function setNetBadge(isOnline) {
  const el = document.getElementById('netStatus');
  if (!el) return;
  el.textContent = isOnline ? '● В сети' : '● Нет сети';
  el.className = 'net-status ' + (isOnline ? 'online' : 'offline');
}

function checkRealConnection() {
  if (!navigator.onLine) { setNetBadge(false); return; }
  const img = new Image();
  let done = false;
  const timer = setTimeout(() => { if (!done) { done = true; setNetBadge(false); } }, 3500);
  img.onload = () => { if (!done) { done = true; clearTimeout(timer); setNetBadge(true); } };
  img.onerror = () => { if (!done) { done = true; clearTimeout(timer); setNetBadge(false); } };
  img.src = 'https://google.com' + Date.now();
}
function setNetBadge(isOnline) {
  const el = document.getElementById('netStatus');
  if (!el) return;
  el.textContent = isOnline ? '● В сети' : '● Нет сети';
  el.className = 'net-status ' + (isOnline ? 'online' : 'offline');
}

function checkRealConnection() {
  if (!navigator.onLine) { setNetBadge(false); return; }
  const img = new Image();
  let done = false;
  const timer = setTimeout(() => { if (!done) { done = true; setNetBadge(false); } }, 3500);
  img.onload = () => { if (!done) { done = true; clearTimeout(timer); setNetBadge(true); } };
  img.onerror = () => { if (!done) { done = true; clearTimeout(timer); setNetBadge(false); } };
  img.src = 'https://google.com' + Date.now();
}


const pad = n => String(n).padStart(2, '0');
const toDateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const formatDateShort = d => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${String(d.getFullYear()).slice(-2)}`;

function getBaseSunday() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = today.getDay() === 0 ? 0 : (7 - today.getDay());
  today.setDate(today.getDate() + diff);
  return today;
}

function getSundayRows() {
  const base = getBaseSunday();
  currentBaseSundayKey = toDateKey(base);
  const rows = [];
  for (let e = 0; e < 12; e++) rows.push({ key: `empty_arch_${e}`, dateStr: '', isEmptyArchive: true, isPast: true });
  for (let w = -26; w <= futureWeeksLimit; w++) {
    const d = new Date(base);
    d.setDate(base.getDate() + w * 7);
    rows.push({ key: toDateKey(d), dateStr: formatDateShort(d), isEmptyArchive: false, isPast: w < 0, isCurrent: w === 0 });
  }
  return rows;
}

function loadLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) store = { cells: JSON.parse(raw).cells || {} };
  } catch (e) {}
  if (store.cells[NOTES_KEY] === undefined) store.cells[NOTES_KEY] = DEFAULT_NOTES_TEXT;
}

function saveLocalStore() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
}

function saveCellChange(key, val) {
  store.cells[key] = val;
  saveLocalStore();
  if (API_URL && API_URL.startsWith('https://google.com')) {
    fetch(API_URL, {
      method: 'POST',
      mode: 'no-cors',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'updateCell', key, value: val })
    }).catch(() => {});
  }
}

function syncFromServer()  checkRealConnection();
  setInterval(checkRealConnection, 5000);
  window.addEventListener('online', checkRealConnection);
  window.addEventListener('offline', () => setNetBadge(false));
 {
  if (!API_URL || !API_URL.startsWith('https://google.com')) return;
  if (document.activeElement && document.activeElement.isContentEditable) return;
  fetch(`${API_URL}?api=1&t=${Date.now()}`, { method: 'GET', cache: 'no-store', redirect: 'follow' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => {
      if (data && data.cells) {
        const prevNotes = store.cells[NOTES_KEY];
        store.cells = data.cells;
        if (store.cells[NOTES_KEY] === undefined) {
          store.cells[NOTES_KEY] = prevNotes !== undefined ? prevNotes : DEFAULT_NOTES_TEXT;
        }
        saveLocalStore();
        renderNotesBox();
        renderTable(true);
      }
    })
    .catch(() => {});
}

function toggleEditMode() {
  if (isEditEnabled && document.activeElement?.isContentEditable) document.activeElement.blur();
  isEditEnabled = !isEditEnabled;
  document.getElementById('editControlGroup').classList.toggle('active', isEditEnabled);
  renderNotesBox();
  renderTable(true);
}

function toggleArchive() {
  if (isEditEnabled && document.activeElement?.isContentEditable) document.activeElement.blur();
  showArchive = !showArchive;
  document.getElementById('archiveControlGroup').classList.toggle('active', showArchive);
  renderTable(false);
}

function formatNotesHtml(text) {
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const classes = ['thought-1', 'thought-2', 'thought-3'];

  let parts = text.split(/\n+/).filter(p => p.trim() !== '');
  if (parts.length <= 1) {
    parts = text
      .split(/(?=(?:Обновл[её]нные|Публичная речь|Неиспользуемые))/i)
      .filter(p => p.trim() !== '');
  }

  return parts.map((part, idx) => {
    const cls = classes[idx % classes.length];
    const colonIdx = part.indexOf(':');
    if (colonIdx !== -1 && colonIdx < 45) {
      const title = esc(part.slice(0, colonIdx + 1));
      const body = esc(part.slice(colonIdx + 1));
      return `<div class="${cls}"><span class="thought-title">${title}</span>${body}</div>`;
    }
    return `<div class="${cls}">${esc(part)}</div>`;
  }).join('');
}

function renderNotesBox() {
  const box = document.getElementById('notesBox');
  const val = store.cells[NOTES_KEY] ?? DEFAULT_NOTES_TEXT;
  if (isEditEnabled) {
    if (document.activeElement !== box) box.textContent = val;
    box.contentEditable = 'true';
  } else {
    box.contentEditable = 'false';
    box.innerHTML = formatNotesHtml(val);
  }
}

function renderTable(preserveScroll) {
  const scroller = document.getElementById('scrollContainer');
  const prevScroll = scroller.scrollTop;
  const table = document.getElementById('scheduleTable');
  const colgroup = table.querySelector('colgroup');
  table.innerHTML = '';
  if (colgroup) table.appendChild(colgroup);

  const thead = document.createElement('thead');
  const trHead = document.createElement('tr');
  COL_HEADERS.forEach(t => { const th = document.createElement('th'); th.textContent = t; trHead.appendChild(th); });
  thead.appendChild(trHead);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  let currentRow = null;
  const rows = getSundayRows().filter(r => showArchive || !r.isPast);

  rows.forEach(row => {
    const tr = document.createElement('tr');
    if (row.isPast) tr.classList.add('archive-row');
    if (row.isCurrent) currentRow = tr;

    const dateTd = document.createElement('td');
    if (!row.isEmptyArchive) {
      const span = document.createElement('span');
      span.className = 'date-sub';
      span.textContent = row.dateStr;
      dateTd.appendChild(span);
    }
    tr.appendChild(dateTd);

    for (let c = 1; c <= 4; c++) {
      const td = document.createElement('td');
      td.className = c === 1 ? 'col-wide' : (c === 3 ? 'col-who' : 'col-narrow');
      const key = `${row.key}|c${c}`;
      td.textContent = store.cells[key] || '';
      if (isEditEnabled) {
        td.contentEditable = 'true';
        td.addEventListener('blur', () => {
          const txt = td.innerText.replace(/\r\n/g, '\n').trim();
          if (txt !== (store.cells[key] || '')) saveCellChange(key, txt);
        });
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  requestAnimationFrame(() => {
    if (preserveScroll) scroller.scrollTop = prevScroll;
    else if (currentRow) scroller.scrollTop = Math.max(0, currentRow.offsetTop - tbody.offsetTop);
    isAppendingRows = false;
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadLocalStore();
  const box = document.getElementById('notesBox');
  box.addEventListener('blur', () => {
    const txt = box.innerText.replace(/\r\n/g, '\n').trim();
    if (txt !== (store.cells[NOTES_KEY] ?? DEFAULT_NOTES_TEXT)) saveCellChange(NOTES_KEY, txt);
  });
  renderNotesBox();
  renderTable(false);
  syncFromServer();
  setTimeout(syncFromServer, 2000);

  window.addEventListener('online', syncFromServer);
  window.addEventListener('focus', syncFromServer);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncFromServer();
  });

  const scroller = document.getElementById('scrollContainer');
  scroller.addEventListener('scroll', () => {
    if (!isAppendingRows && !document.activeElement?.isContentEditable && scroller.scrollHeight - (scroller.scrollTop + scroller.clientHeight) < 400) {
      isAppendingRows = true;
      futureWeeksLimit += 20;
      renderTable(true);
    }
  });
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
