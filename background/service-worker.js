const DEFAULT_SETTINGS = {
  enabled: false,
  mode: 'auto',
  savedDictionary: []
};

const pendingLookups = new Map();

function updateBadge(enabled, count = null) {
  if (!enabled) {
    chrome.action.setBadgeText({ text: '' });
    return;
  }
  const text = count && count > 0 ? String(count) : 'ON';
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: '#7c3aed' });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(DEFAULT_SETTINGS, (existing) => {
    chrome.storage.local.set({
      enabled: Boolean(existing.enabled),
      mode: existing.mode || 'auto',
      savedDictionary: Array.isArray(existing.savedDictionary) ? existing.savedDictionary : []
    });
    updateBadge(Boolean(existing.enabled));
  });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.enabled) {
    updateBadge(Boolean(changes.enabled.newValue));
  }
});

async function fetchWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromDictionaryApi(word) {
  try {
    const res = await fetchWithTimeout(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    const first = Array.isArray(json) ? json[0] : null;
    if (!first) return null;

    const phonetic =
      first.phonetic ||
      (Array.isArray(first.phonetics) ? first.phonetics.find((p) => p.text)?.text : '') ||
      '';

    const meaningObj = Array.isArray(first.meanings) ? first.meanings[0] : null;
    const defObj = meaningObj?.definitions?.[0];
    if (!defObj?.definition) return null;

    return {
      term: first.word || word,
      phonetic,
      category: meaningObj.partOfSpeech || 'Term',
      meaning: defObj.definition,
      example: defObj.example || '',
      source: 'Dictionary'
    };
  } catch {
    return null;
  }
}

async function fetchFromWikipedia(word) {
  try {
    const res = await fetchWithTimeout(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (json.type === 'disambiguation' || !json.extract) return null;

    // Keep first 1-2 sentences for a concise side-panel meaning
    const sentences = json.extract.match(/[^.!?]+[.!?]+/g) || [json.extract];
    const concise = sentences.slice(0, 2).join(' ').trim();
    if (!concise) return null;

    return {
      term: json.title || word,
      phonetic: '',
      category: json.description || 'Concept',
      meaning: concise,
      example: '',
      source: 'Wikipedia'
    };
  } catch {
    return null;
  }
}

async function lookupAndSaveWord(rawWord) {
  const word = String(rawWord || '').toLowerCase().trim();
  if (!word || word.length < 5) return { found: false };

  // Check if already saved in user's dictionary
  const data = await chrome.storage.local.get({ savedDictionary: [] });
  const saved = Array.isArray(data.savedDictionary) ? data.savedDictionary : [];
  const existing = saved.find((item) => item.term?.toLowerCase() === word);
  if (existing) {
    return { found: true, entry: existing };
  }

  // Deduplicate concurrent requests for the same word
  if (pendingLookups.has(word)) {
    return pendingLookups.get(word);
  }

  const promise = (async () => {
    let result = await fetchFromDictionaryApi(word);
    if (!result) {
      result = await fetchFromWikipedia(word);
    }
    if (!result) {
      return { found: false };
    }

    const entry = {
      ...result,
      term: word,
      savedAt: Date.now()
    };

    const latest = await chrome.storage.local.get({ savedDictionary: [] });
    const list = Array.isArray(latest.savedDictionary) ? latest.savedDictionary : [];
    if (!list.some((item) => item.term?.toLowerCase() === word)) {
      const updated = [entry, ...list];
      await chrome.storage.local.set({ savedDictionary: updated });
    }

    return { found: true, entry };
  })();

  pendingLookups.set(word, promise);
  try {
    return await promise;
  } finally {
    pendingLookups.delete(word);
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'PODHELP_TERM_COUNT') {
    chrome.storage.local.get({ enabled: false }, (data) => {
      updateBadge(Boolean(data.enabled), msg.count);
    });
    return false;
  }

  if (msg?.type === 'LOOKUP_WORD') {
    lookupAndSaveWord(msg.word)
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ found: false }));
    return true; // Keep message channel open for async sendResponse
  }

  return false;
});
