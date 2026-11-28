const API_URL = 'https://script.google.com/macros/s/AKfycbxkEuIpbn5YwKBWuSkGt-ZKYPx6g9LwqOSWo2h3joKzY2V3EinJiLPWx9FcQIZ8gCdspA/exec';
const STORAGE_KEY = 'sunday_schedule_data_clean_v1';
const ROW_LABELS = ['Песня', 'Речь', '№', 'Иллюстр.', 'Кто', 'Контакт'];

let isEditEnabled = false;
let showArchive = false;
let futureWeeksLimit = 26;
let currentBaseSundayKey = '';
let isAppendingCols = false;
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

function getSundayColumns() {
  const baseSunday = getBaseSunday();
  currentBaseSundayKey = toDateKey(baseSunday);
  const cols = [];
  for (let w = -16; w <= futureWeeksLimit; w++) {
    const d = new Date(baseSunday);
    d.setDate(baseSunday.getDate() + w * 7);
    cols.push({
      key: toDateKey(d),
      dateStr: formatDateShort(d),
      isPast: w < 0,
      isCurrent: w === 0
    });
  }
  return cols;
}

function loadLocalStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') store = { cells: parsed.cells || {} };
    }
  } catch (e) {}
}

function saveLocalStore() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
}

function toggleEditMode() {
  isEditEnabled = !isEditEnabled;
  const group = document.getElementById('editControlGroup');
  if (group) {
    group.setAttribute('aria-checked', isEditEnabled ? 'true' : 'false');
    group.classList.toggle('active', isEditEnabled);
  }
  renderTable(true);
}

function toggleArchive() {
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
  if (API_URL && API_URL.startsWith('https://script.google.com')) {
    fetch(API_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'updateCell', key: cellKey, value: newValue })
    }).catch(() => {});
  }
}

function renderTable(preserveScroll) {
  const scroller = document.getElementById('scrollContainer');
  const prevScroll = scroller ? scroller.scrollLeft : 0;
  const table = document.getElementById('scheduleTable');
  if (!table) return;

  const allCols = getSundayColumns();
  const visibleCols = showArchive ? allCols : allCols.filter(c => !c.isPast);
  table.innerHTML = '';

  const theadRow = document.createElement('tr');
  const cornerTh = document.createElement('th');
  cornerTh.textContent = '';
  theadRow.appendChild(cornerTh);

  let currentColIndex = -1;
  visibleCols.forEach((col, idx) => {
    if (col.isCurrent) currentColIndex = idx + 1;
    const th = document.createElement('th');
    if (col.isPast) th.classList.add('archive-col');

    const weekdaySpan = document.createElement('span');
    weekdaySpan.className = 'th-weekday';
    weekdaySpan.textContent = 'Воскресенье';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'th-date';
    dateSpan.textContent = col.dateStr;

    th.appendChild(weekdaySpan);
    th.appendChild(dateSpan);
    theadRow.appendChild(th);
  });
  table.appendChild(theadRow);

  ROW_LABELS.forEach((label, rowIdx) => {
    const tr = document.createElement('tr');
    const labelTd = document.createElement('td');
    labelTd.textContent = label;
    tr.appendChild(labelTd);

    visibleCols.forEach(col => {
      const td = document.createElement('td');
      const cellKey = `${col.key}|r${rowIdx}`;
      const val = store.cells[cellKey] || '';
      td.textContent = val;

      if (isEditEnabled) {
        td.contentEditable = 'true';
        td.addEventListener('blur', () => {
          if (td.textContent !== val) saveCellChange(cellKey, td.textContent);
        });
      }
      tr.appendChild(td);
    });
    table.appendChild(tr);
  });

  setTimeout(() => {
    if (!scroller) return;
    if (preserveScroll) {
      scroller.scrollLeft = prevScroll;
    } else if (currentColIndex > 0) {
      const headers = table.querySelectorAll('tr:first-child th');
      const stickyW = headers ? headers.offsetWidth : 78;
      const targetTh = headers[currentColIndex];
      if (targetTh) scroller.scrollLeft = Math.max(0, targetTh.offsetLeft - stickyW);
    }
    isAppendingCols = false;
  }, 30);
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
    if (isAppendingCols || (document.activeElement && document.activeElement.isContentEditable)) return;
    const distanceToRight = scroller.scrollWidth - (scroller.scrollLeft + scroller.clientWidth);
    if (distanceToRight < 450) {
      isAppendingCols = true;
      futureWeeksLimit += 20;
      renderTable(true);
    }
  });
}

function syncFromServer() {
  if (!API_URL || !API_URL.startsWith('https://script.google.com')) return;
  if (!navigator.onLine) return;
  fetch(`${API_URL}?api=1&t=${Date.now()}`, { redirect: 'follow' })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(data => {
      if (data && data.cells) {
        store.cells = data.cells || store.cells;
        saveLocalStore();
        renderTable(true);
      }
    })
    .catch(() => {});
}

function initApp() {
  loadLocalStore();
  renderTable(false);
  setupInfiniteScroll();
  syncFromServer();
  setInterval(checkNewWeekAndShift, 60000);

  window.addEventListener('online', () => { checkNewWeekAndShift(); syncFromServer(); });
  window.addEventListener('focus', checkNewWeekAndShift);

  function disableEditOnExit() {
    if (document.activeElement && document.activeElement.isContentEditable) document.activeElement.blur();
    if (isEditEnabled) {
      isEditEnabled = false;
      const group = document.getElementById('editControlGroup');
      if (group) {
        group.setAttribute('aria-checked', 'false');
        group.classList.remove('active');
      }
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
