const DEFAULT_SETTINGS = {
  enabled: false,
  mode: 'auto',
  savedDictionary: []
};

const toggleEnabled = document.getElementById('toggle-enabled');
const modeSelect = document.getElementById('mode-select');
const statusBanner = document.getElementById('status-banner');
const statusMsg = document.getElementById('status-msg');
const dictCountEl = document.getElementById('dict-count');
const dictSearch = document.getElementById('dict-search');
const dictList = document.getElementById('dict-list');
const btnExport = document.getElementById('btn-export');
const btnClear = document.getElementById('btn-clear');

let savedDictionary = [];

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updateStatusBanner(enabled) {
  statusBanner.classList.toggle('is-on', enabled);
  statusMsg.textContent = enabled
    ? 'PodHelp is ON — Listening & saving tough words'
    : 'PodHelp is OFF — Toggle ON while watching YouTube';
}

function renderDictionary() {
  dictCountEl.textContent = String(savedDictionary.length);

  const q = dictSearch.value.trim().toLowerCase();
  const filtered = q
    ? savedDictionary.filter(
        (item) =>
          item.term.toLowerCase().includes(q) ||
          item.meaning.toLowerCase().includes(q) ||
          (item.category || '').toLowerCase().includes(q)
      )
    : savedDictionary;

  if (filtered.length === 0) {
    dictList.innerHTML = `<div class="hint" style="padding:10px;text-align:center;">${
      savedDictionary.length === 0
        ? 'No words saved yet. Watch a YouTube podcast with PodHelp ON and tough words will appear and save here automatically.'
        : 'No matching saved words found.'
    }</div>`;
    return;
  }

  dictList.innerHTML = filtered
    .map(
      (item) => `
      <div class="dict-item">
        <div class="dict-item-top">
          <span class="dict-term">${escapeHtml(item.term)}</span>
          <span class="dict-cat">${escapeHtml(item.category || 'Term')}</span>
        </div>
        <div class="dict-meaning">${escapeHtml(item.meaning)}</div>
      </div>
    `
    )
    .join('');
}

function init() {
  chrome.storage.local.get(DEFAULT_SETTINGS, (data) => {
    toggleEnabled.checked = Boolean(data.enabled);
    modeSelect.value = data.mode || 'auto';
    savedDictionary = Array.isArray(data.savedDictionary) ? data.savedDictionary : [];
    updateStatusBanner(toggleEnabled.checked);
    renderDictionary();
  });
}

toggleEnabled.addEventListener('change', () => {
  const enabled = toggleEnabled.checked;
  chrome.storage.local.set({ enabled });
  updateStatusBanner(enabled);
});

modeSelect.addEventListener('change', () => {
  chrome.storage.local.set({ mode: modeSelect.value });
});

dictSearch.addEventListener('input', renderDictionary);

btnExport.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(savedDictionary, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'dictionary.json';
  a.click();
  URL.revokeObjectURL(url);
});

btnClear.addEventListener('click', () => {
  savedDictionary = [];
  chrome.storage.local.set({ savedDictionary: [] }, renderDictionary);
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.savedDictionary) {
    savedDictionary = Array.isArray(changes.savedDictionary.newValue)
      ? changes.savedDictionary.newValue
      : [];
    renderDictionary();
  }
});

init();
