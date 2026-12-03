const STORAGE_NOTES_KEY = 'schedule_notes_html_v1';
const STORAGE_ROWS_KEY = 'schedule_rows_v1';
const STORAGE_ARCHIVE_KEY = 'schedule_show_archive_v1';
const API_URL = 'https://script.google.com/macros/s/AKfycbzLkQUD-J9y-Z_PABfyjbqV9CJr1oXzLNvx3XEtCNYvKRcGLYvpptkaKkJVkBUoAeGMRQ/exec';

const DEFAULT_ROWS = [
  {
    dateMain: '06.12',
    dateSub: 'Вс',
    wide: 'Основной пункт графика',
    narrow1: '1',
    who: 'Ответственный',
    narrow2: '✓',
    archived: false
  },
  {
    dateMain: '13.12',
    dateSub: 'Вс',
    wide: 'Архивный пункт для примера',
    narrow1: '2',
    who: 'Участник',
    narrow2: '',
    archived: true
  }
];

let isEditMode = false;
let showArchive = localStorage.getItem(STORAGE_ARCHIVE_KEY) === 'true';
let rowsData = loadRows();

function loadRows() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_ROWS_KEY));
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (e) {}
  return DEFAULT_ROWS.slice();
}

function saveRows() {
  localStorage.setItem(STORAGE_ROWS_KEY, JSON.stringify(rowsData));
  syncWithServer();
}

function updateNetworkStatus() {
  const statusEl = document.getElementById('networkStatus');
  if (!statusEl) return;
  const online = navigator.onLine;
  statusEl.textContent = online ? 'В сети' : 'Не в сети';
  statusEl.classList.toggle('online', online);
  statusEl.classList.toggle('offline', !online);
}

function syncWithServer() {
  if (!navigator.onLine) return;
  fetch(API_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rows: rowsData, notes: localStorage.getItem(STORAGE_NOTES_KEY) })
  }).catch(() => {});
}

function renderTable() {
  const table = document.getElementById('scheduleTable');
  if (!table) return;

  const colgroup = table.querySelector('colgroup');
  table.innerHTML = '';
  if (colgroup) table.appendChild(colgroup);

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  ['Дата', 'Пункт / График', '№', 'Кто', 'Статус'].forEach(title => {
    const th = document.createElement('th');
    th.textContent = title;
    headerRow.appendChild(th);
  });
  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  rowsData.forEach((item, idx) => {
    if (item.archived && !showArchive) return;

    const tr = document.createElement('tr');
    if (item.archived) tr.classList.add('archive-row');

    const tdDate = document.createElement('td');
    tdDate.textContent = item.dateMain || '';
    if (item.dateSub) {
      const sub = document.createElement('span');
      sub.className = 'date-sub';
      sub.textContent = item.dateSub;
      tdDate.appendChild(sub);
    }

    const tdWide = document.createElement('td');
    tdWide.className = 'col-wide';
    tdWide.textContent = item.wide || '';

    const tdNarrow1 = document.createElement('td');
    tdNarrow1.className = 'col-narrow';
    tdNarrow1.textContent = item.narrow1 || '';

    const tdWho = document.createElement('td');
    tdWho.className = 'col-who';
    tdWho.textContent = item.who || '';

    const tdNarrow2 = document.createElement('td');
    tdNarrow2.className = 'col-narrow';
    tdNarrow2.textContent = item.narrow2 || '';

    const cells = [
      { el: tdDate, field: 'dateMain' },
      { el: tdWide, field: 'wide' },
      { el: tdNarrow1, field: 'narrow1' },
      { el: tdWho, field: 'who' },
      { el: tdNarrow2, field: 'narrow2' }
    ];

    cells.forEach(({ el, field }) => {
      el.contentEditable = isEditMode ? 'true' : 'false';
      el.addEventListener('blur', () => {
        rowsData[idx][field] = el.textContent.trim();
        saveRows();
      });
    });

    tr.append(tdDate, tdWide, tdNarrow1, tdWho, tdNarrow2);
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
}

function toggleArchive() {
  showArchive = !showArchive;
  localStorage.setItem(STORAGE_ARCHIVE_KEY, String(showArchive));
  const group = document.getElementById('archiveControlGroup');
  if (group) group.classList.toggle('active', showArchive);
  renderTable();
}

function toggleEditMode() {
  isEditMode = !isEditMode;
  const group = document.getElementById('editControlGroup');
  if (group) group.classList.toggle('active', isEditMode);

  const notesBox = document.getElementById('notesBox');
  if (notesBox) {
    notesBox.contentEditable = isEditMode ? 'true' : 'false';
    if (!isEditMode) {
      localStorage.setItem(STORAGE_NOTES_KEY, notesBox.innerHTML);
      syncWithServer();
    }
  }
  renderTable();
}

function initNotes() {
  const notesBox = document.getElementById('notesBox');
  if (!notesBox) return;
  const savedNotes = localStorage.getItem(STORAGE_NOTES_KEY);
  if (savedNotes) notesBox.innerHTML = savedNotes;
  notesBox.contentEditable = 'false';

  notesBox.addEventListener('input', () => {
    localStorage.setItem(STORAGE_NOTES_KEY, notesBox.innerHTML);
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const archiveGroup = document.getElementById('archiveControlGroup');
  if (archiveGroup) archiveGroup.classList.toggle('active', showArchive);

  updateNetworkStatus();
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);

  initNotes();
  renderTable();
  registerServiceWorker();
});
