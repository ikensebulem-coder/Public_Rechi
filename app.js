const API_URL = 'https://google.com';
const STORAGE_KEY = 'sunday_schedule_data_clean_v1';
const NOTES_KEY = 'notes_banner_v3';
const DEFAULT_NOTES_TEXT = 'Неиспользуемые речи после 01.09.26: № 84, 85, 87, 92, 94, 97, 105, 106, 109, 117, 119, 120, 124, 126, 139, 141, 144, 145, 148, 149, 151, 154, 155, 157, 158, 163, 164, 165, 167, 168.';
const COL_HEADERS = ['Дата', 'Речь', 'П', 'Кто', 'Илл.'];

let isEditEnabled = false;
let showArchive = false;
let futureWeeksLimit = 26;
let currentBaseSundayKey = '';
let isAppendingRows = false;
let store = { cells: {} };

function toDateKey(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function formatDateShort(date) {
  const pad = n => String(n).padStart(2, '0');
  const yy = String(date.getFullYear()).slice(-2);
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${yy}`;
}

function getBaseSunday() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = today.getDay();
  const diffToSunday = day === 0 ? 0 : (7 - day);
  const base = new Date(today);
  base.setDate(today.getDate() + diffToSunday);
  return base;
}

function getSundayRows() {
  const baseSunday = getBaseSunday();
  currentBaseSundayKey = toDateKey(baseSunday);
  const rows = [];

  for (let e = 0; e < 12; e++) {
    rows.push({
      key: `empty_arch_${e}`,
      dateStr: '',
      isEmptyArchive: true,
      isPast: true,
      isCurrent: false
    });
  }

  for (let w = -26; w <= futureWeeksLimit; w++) {
    const d = new Date(baseSunday);
    d.setDate(baseSunday.getDate() + w * 7);
    rows.push({
      key: toDateKey(d),
      dateStr: formatDateShort(d),
      isEmptyArchive: false,
      isPast: w < 0,
      isCurrent: w === 0
    });
  }
  return rows;
}

function normalizeServerCells(rawCells) {
  const result = Object.assign({}, rawCells || {});
  const legacyMap = { r1: 'c1', r0: 'c2', r4: 'c3', r3: 'c4' };
  Object.keys(result).forEach(k => {
    const parts = k.split('|');
    if (parts.length === 2 && legacyMap[parts]) {
      const newKey = `${parts}|${legacyMap[parts]}`;
      if (!result[newKey] && result[k]) {
        result[newKey] = result[k];
      }
    }
  });
  return result;
}

function loadLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') store = { cells: normalizeServerCells(parsed.cells) };
    }
  } catch (e) {}
  if (store.cells[NOTES_KEY] === undefined) {
    store.cells[NOTES_KEY] = DEFAULT_NOTES_TEXT;
  }
}

function saveLocalStore() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
}

function toggleEditMode() {
  if (isEditEnabled && document.activeElement && document.activeElement.isContentEditable) {
    document.activeElement.blur();
  }
  isEditEnabled = !isEditEnabled;
  const group = document.getElementById('editControlGroup');
  if (group) {
    group.setAttribute('aria-checked', isEditEnabled ? 'true' : 'false');
    group.classList.toggle('active', isEditEnabled);
  }
  renderNotesBox();
  renderTable(true);
}

function toggleArchive() {
  if (isEditEnabled && document.activeElement && document.activeElement.isContentEditable) {
    document.activeElement.blur();
  }
  showArchive = !showArchive;
  const group = document.getElementById('archiveControlGroup');
  if (group) {
    group.setAttribute('aria-checked', showArchive ? 'true' : 'false');
    group.classList.toggle('active', showArchive);
  }
  renderTable(false);
}

function saveCellChange(cellKey, newValue) {
  store.cells[cellKey] = newValue;
  saveLocalStore();
  if (API_URL && API_URL.startsWith('https://google.com')) {
    fetch(API_URL, {
      method: 'POST',
      mode: 'no-cors',
      cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'updateCell', key: cellKey, value: newValue })
    }).catch(() => {});
  }
}

function renderNotesBox() {
  const box = document.getElementById('notesBox');
  if (!box) return;
  const val = store.cells[NOTES_KEY] !== undefined ? store.cells[NOTES_KEY] : DEFAULT_NOTES_TEXT;
  if (document.activeElement !== box) {
    box.textContent = val;
  }
  box.contentEditable = isEditEnabled ? 'true' : 'false';
}

function setupNotesBox() {
  const box = document.getElementById('notesBox');
  if (!box) return;
  box.addEventListener('blur', () => {
    const cleanText = box.innerText.replace(/\r\n/g, '\n').trim();
    const currentSaved = store.cells[NOTES_KEY] !== undefined ? store.cells[NOTES_KEY] : DEFAULT_NOTES_TEXT;
    if (cleanText !== currentSaved) {
      saveCellChange(NOTES_KEY, cleanText);
    }
  });
}

function renderTable(preserveScroll) {
  const scroller = document.getElementById('scrollContainer');
  const prevScroll = scroller ? scroller.scrollTop : 0;
  const table = document.getElementById('scheduleTable');
  if (!table) return;

  const allRows = getSundayRows();
  const visibleRows = showArchive ? allRows : allRows.filter(r => !r.isPast);
  const existingColgroup = table.querySelector('colgroup');
  table.innerHTML = '';
  if (existingColgroup) table.appendChild(existingColgroup);

  const thead = document.createElement('thead');
  const headTr = document.createElement('tr');
  COL_HEADERS.forEach(title => {
    const th = document.createElement('th');
    th.textContent = title;
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  let currentRowEl = null;

  visibleRows.forEach(row => {
    const tr = document.createElement('tr');
    if (row.isPast) tr.classList.add('archive-row');
    if (row.isCurrent) currentRowEl = tr;

    const dateTd = document.createElement('td');
    if (!row.isEmptyArchive) {
      const weekdaySpan = document.createElement('span');
      weekdaySpan.className = 'date-weekday';
      weekdaySpan.textContent = 'Воскресенье';

      const subDateSpan = document.createElement('span');
      subDateSpan.className = 'date-sub';
      subDateSpan.textContent = row.dateStr;

      dateTd.appendChild(weekdaySpan);
      dateTd.appendChild(subDateSpan);
    }
    tr.appendChild(dateTd);

    for (let c = 1; c <= 4; c++) {
      const td = document.createElement('td');
      td.className = (c === 1 || c === 3) ? 'col-wide' : 'col-narrow';
      const cellKey = `${row.key}|c${c}`;
      const val = store.cells[cellKey] || '';
      td.textContent = val;

      if (isEditEnabled) {
        td.contentEditable = 'true';
        td.addEventListener('blur', () => {
          const cleanText = td.innerText.replace(/\r\n/g, '\n').trim();
          const currentSaved = store.cells[cellKey] || '';
          if (cleanText !== currentSaved) {
            saveCellChange(cellKey, cleanText);
          }
        });
      }
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  requestAnimationFrame(() => {
    if (scroller) {
      if (preserveScroll) {
        scroller.scrollTop = prevScroll;
      } else if (currentRowEl) {
        scroller.scrollTop = Math.max(0, currentRowEl.offsetTop - tbody.offsetTop);
      } else {
        scroller.scrollTop = 0;
      }
    }
    isAppendingRows = false;
  });
}

function checkNewWeekAndShift() {
  const actualBaseKey = toDateKey(getBaseSunday());
  if (currentBaseSundayKey && actualBaseKey !== currentBaseSundayKey) {
    showArchive = false;
    const group = document.getElementById('archiveControlGroup');
    if (group) {
      group.setAttribute('aria-checked', 'false');
      group.classList.remove('active');
    }
    renderTable(false);
  }
}

function setupInfiniteScroll() {
  const scroller = document.getElementById('scrollContainer');
  if (!scroller) return;
  scroller.addEventListener('scroll', () => {
    if (isAppendingRows || (document.activeElement && document.activeElement.isContentEditable)) return;
    const distanceToBottom = scroller.scrollHeight - (scroller.scrollTop + scroller.clientHeight);
    if (distanceToBottom < 400) {
      isAppendingRows = true;
      futureWeeksLimit += 20;
      renderTable(true);
    }
  });
}

function syncFromServer() {
  if (!API_URL || !API_URL.startsWith('https://google.com')) return;
  if (document.activeElement && document.activeElement.isContentEditable) return;
  fetch(`${API_URL}?api=1&t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    redirect: 'follow'
  })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => {
      if (data && data.cells) {
        const hadDefaultNotes = store.cells[NOTES_KEY];
        store.cells = normalizeServerCells(data.cells);
        if (store.cells[NOTES_KEY] === undefined) {
          store.cells[NOTES_KEY] = hadDefaultNotes !== undefined ? hadDefaultNotes : DEFAULT_NOTES_TEXT;
        }
        saveLocalStore();
        renderNotesBox();
        renderTable(true);
      }
    })
    .catch(() => {});
}

function initApp() {
  loadLocalStore();
  setupNotesBox();
  renderNotesBox();
  renderTable(false);
  setupInfiniteScroll();
  syncFromServer();
  setTimeout(syncFromServer, 2000);
  setInterval(checkNewWeekAndShift, 60000);

  window.addEventListener('online', () => { checkNewWeekAndShift(); syncFromServer(); });
  window.addEventListener('focus', () => { checkNewWeekAndShift(); syncFromServer(); });

  function disableEditOnExit() {
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    if (isEditEnabled) {
      isEditEnabled = false;
      const group = document.getElementById('editControlGroup');
      if (group) {
group.setAttribute('aria-checked', 'false');
group.classList.remove('active');
}
renderNotesBox();
renderTable(true);
}
}
window.addEventListener('pagehide', disableEditOnExit);
document.addEventListener('visibilitychange', () => {
if (document.visibilityState === 'hidden') disableEditOnExit();
else if (document.visibilityState === 'visible') {
checkNewWeekAndShift();
syncFromServer();
}
});
}
if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', initApp);
else initApp();
if ('serviceWorker' in navigator) {
window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
