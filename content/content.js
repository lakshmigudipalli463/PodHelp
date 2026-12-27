(() => {
  const DEFAULT_SETTINGS = {
    enabled: false,
    mode: 'auto', // 'auto' (YouTube Transcript/Captions) | 'mic' (Web Speech API)
    savedDictionary: []
  };

  let settings = { ...DEFAULT_SETTINGS };
  let liveTerms = []; // Terms detected in the current podcast session
  let attemptedWords = new Set(); // Words already checked this session
  let currentTab = 'live'; // 'live' | 'dictionary'
  let searchQuery = '';
  let currentVideoId = null;

  // TimedText transcript segments synced to video.currentTime
  let transcriptSegments = []; // { startSec, endSec, text }
  let lastProcessedSegmentIdx = -1;
  let syncTimer = null;
  let captionObserver = null;
  let recognition = null;
  let lastHeardText = '';

  // ---------- Balanced JSON Extractor for YouTube captionTracks ----------
  function extractJsonArray(source, marker) {
    const idx = source.indexOf(marker);
    if (idx === -1) return null;
    const start = source.indexOf('[', idx + marker.length);
    if (start === -1) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;

    for (let i = start; i < source.length; i++) {
      const ch = source[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (inString) continue;

      if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          try {
            return JSON.parse(source.slice(start, i + 1));
          } catch {
            return null;
          }
        }
      }
    }
    return null;
  }

  // ---------- Storage ----------
  function loadSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get(DEFAULT_SETTINGS, (data) => {
        settings = {
          enabled: Boolean(data.enabled),
          mode: data.mode || 'auto',
          savedDictionary: Array.isArray(data.savedDictionary) ? data.savedDictionary : []
        };
        resolve(settings);
      });
    });
  }

  // ---------- UI Creation ----------
  function ensurePanel() {
    let panel = document.getElementById('podhelp-panel');
    if (panel) return panel;

    panel = document.createElement('aside');
    panel.id = 'podhelp-panel';
    panel.className = 'podhelp-hidden';
    panel.innerHTML = `
      <div class="podhelp-header" id="podhelp-drag-handle">
        <div class="podhelp-brand">
          <div class="podhelp-logo">P</div>
          <div>
            <div class="podhelp-title">PodHelp</div>
          </div>
          <span class="podhelp-status" id="podhelp-status">
            <span class="podhelp-dot"></span>
            <span id="podhelp-status-text">Listening</span>
          </span>
        </div>
        <div class="podhelp-controls">
          <button class="podhelp-icon-btn" id="podhelp-btn-min" title="Minimize">−</button>
          <button class="podhelp-icon-btn" id="podhelp-btn-close" title="Turn Off PodHelp">✕</button>
        </div>
      </div>

      <div class="podhelp-hearing">
        <div class="podhelp-hearing-label">Listening to Podcast</div>
        <div class="podhelp-hearing-text" id="podhelp-hearing-text">Waiting for spoken words…</div>
      </div>

      <div class="podhelp-tabs">
        <button class="podhelp-tab active" data-tab="live" id="podhelp-tab-live">Live Terms (0)</button>
        <button class="podhelp-tab" data-tab="dictionary" id="podhelp-tab-dict">Saved Dictionary (0)</button>
      </div>

      <div class="podhelp-body" id="podhelp-body"></div>
    `;

    document.body.appendChild(panel);
    wirePanelEvents(panel);
    makeDraggable(panel, panel.querySelector('#podhelp-drag-handle'));
    return panel;
  }

  function wirePanelEvents(panel) {
    panel.querySelector('#podhelp-btn-min').addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.toggle('podhelp-minimized');
      const btn = panel.querySelector('#podhelp-btn-min');
      btn.textContent = panel.classList.contains('podhelp-minimized') ? '+' : '−';
    });

    panel.querySelector('#podhelp-btn-close').addEventListener('click', (e) => {
      e.stopPropagation();
      chrome.storage.local.set({ enabled: false });
    });

    panel.querySelector('#podhelp-tab-live').addEventListener('click', () => {
      currentTab = 'live';
      renderBody();
    });

    panel.querySelector('#podhelp-tab-dict').addEventListener('click', () => {
      currentTab = 'dictionary';
      renderBody();
    });
  }

  function makeDraggable(panel, handle) {
    let isDragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      isDragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      panel.style.right = 'auto';
      panel.style.left = `${origLeft}px`;
      panel.style.top = `${origTop}px`;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const newLeft = Math.max(8, Math.min(window.innerWidth - panel.offsetWidth - 8, origLeft + dx));
      const newTop = Math.max(8, Math.min(window.innerHeight - 60, origTop + dy));
      panel.style.left = `${newLeft}px`;
      panel.style.top = `${newTop}px`;
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
    });
  }

  function formatTimestamp(sec) {
    if (typeof sec !== 'number' || Number.isNaN(sec) || sec < 0) return 'Live';
    const total = Math.floor(sec);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function updateStatusUI(text, isPaused = false) {
    const statusEl = document.getElementById('podhelp-status');
    const textEl = document.getElementById('podhelp-status-text');
    if (!statusEl || !textEl) return;
    textEl.textContent = text;
    statusEl.classList.toggle('is-paused', isPaused);
  }

  function updateHearingUI(text) {
    const el = document.getElementById('podhelp-hearing-text');
    if (!el || !text) return;
    el.textContent = text;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderBody() {
    const panel = ensurePanel();
    const liveTab = panel.querySelector('#podhelp-tab-live');
    const dictTab = panel.querySelector('#podhelp-tab-dict');
    const body = panel.querySelector('#podhelp-body');

    liveTab.textContent = `Live Terms (${liveTerms.length})`;
    dictTab.textContent = `Saved Dictionary (${settings.savedDictionary.length})`;
    liveTab.classList.toggle('active', currentTab === 'live');
    dictTab.classList.toggle('active', currentTab === 'dictionary');

    if (currentTab === 'live') {
      if (liveTerms.length === 0) {
        body.innerHTML = `
          <div class="podhelp-empty">
            <div class="podhelp-empty-title">Listening for tough words…</div>
            <div>As the podcast plays, any tough word spoken will be defined here and automatically saved to your dictionary.</div>
          </div>
        `;
        return;
      }

      body.innerHTML = liveTerms
        .map((item, idx) => {
          const isNewClass = idx === 0 && Date.now() - item.addedAt < 6000 ? 'is-new' : '';
          const timeLabel = formatTimestamp(item.timestamp);
          return `
            <div class="podhelp-card ${isNewClass}">
              <div class="podhelp-card-top">
                <div class="podhelp-term">${escapeHtml(item.term)} ${item.phonetic ? `<span style="font-weight:400;font-size:11px;color:#9ca3af;">${escapeHtml(item.phonetic)}</span>` : ''}</div>
                <div class="podhelp-meta">
                  <span class="podhelp-badge">${escapeHtml(item.category)}</span>
                  <button class="podhelp-time" data-seek="${item.timestamp ?? ''}" title="Jump to moment">${timeLabel}</button>
                </div>
              </div>
              <div class="podhelp-meaning">${escapeHtml(item.meaning)}</div>
              ${item.example ? `<div class="podhelp-example">"${escapeHtml(item.example)}"</div>` : ''}
            </div>
          `;
        })
        .join('');

      body.querySelectorAll('.podhelp-time').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sec = parseFloat(btn.getAttribute('data-seek'));
          const video = document.querySelector('video');
          if (video && !Number.isNaN(sec)) {
            video.currentTime = Math.max(0, sec - 2);
            video.play().catch(() => {});
          }
        });
      });
      return;
    }

    // Saved Dictionary Tab (only words captured from podcasts)
    const saved = settings.savedDictionary || [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? saved.filter(
          (t) =>
            t.term.toLowerCase().includes(q) ||
            t.meaning.toLowerCase().includes(q) ||
            (t.category || '').toLowerCase().includes(q)
        )
      : saved;

    body.innerHTML = `
      <div class="podhelp-search-row">
        <input class="podhelp-input" id="podhelp-dict-search" type="text" placeholder="Search ${saved.length} saved words…" value="${escapeHtml(searchQuery)}" />
        <button class="podhelp-btn podhelp-btn-secondary" id="podhelp-export-dict" title="Download dictionary.json">Export</button>
      </div>
      ${
        filtered.length === 0
          ? `<div class="podhelp-empty">${
              saved.length === 0
                ? 'Your dictionary is empty. Watch a podcast with PodHelp ON and tough words will be saved here automatically!'
                : 'No matching saved words found.'
            }</div>`
          : filtered
              .map(
                (item) => `
          <div class="podhelp-card">
            <div class="podhelp-card-top">
              <div class="podhelp-term">${escapeHtml(item.term)}</div>
              <span class="podhelp-badge">${escapeHtml(item.category || 'Term')}</span>
            </div>
            <div class="podhelp-meaning">${escapeHtml(item.meaning)}</div>
            ${item.example ? `<div class="podhelp-example">"${escapeHtml(item.example)}"</div>` : ''}
          </div>
        `
              )
              .join('')
      }
    `;

    const searchInput = body.querySelector('#podhelp-dict-search');
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderBody();
      const refreshed = document.getElementById('podhelp-dict-search');
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });

    body.querySelector('#podhelp-export-dict').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'dictionary.json';
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  // ---------- Tough-Word Detection & Background Lookup ----------
  function processSpokenText(rawText, timestampSec) {
    if (!rawText) return;
    const cleaned = rawText.replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned === lastHeardText) return;
    lastHeardText = cleaned;
    updateHearingUI(cleaned);

    // Extract alphabetic words
    const words = cleaned.toLowerCase().match(/\b[a-z]{5,}\b/g);
    if (!words) return;

    for (const word of words) {
      if (attemptedWords.has(word)) continue;
      if (typeof window.PODHELP_IS_TOUGH_WORD === 'function' && !window.PODHELP_IS_TOUGH_WORD(word)) {
        continue;
      }
      attemptedWords.add(word);
      lookupWordViaBackground(word, timestampSec);
    }
  }

  function lookupWordViaBackground(word, timestampSec) {
    chrome.runtime.sendMessage({ type: 'LOOKUP_WORD', word }, (res) => {
      if (chrome.runtime.lastError || !res?.found || !res.entry) return;
      if (liveTerms.some((item) => item.term.toLowerCase() === res.entry.term.toLowerCase())) {
        return;
      }

      liveTerms.unshift({
        term: res.entry.term,
        phonetic: res.entry.phonetic || '',
        category: res.entry.category || 'Term',
        meaning: res.entry.meaning,
        example: res.entry.example || '',
        timestamp: timestampSec,
        addedAt: Date.now()
      });

      chrome.runtime.sendMessage({
        type: 'PODHELP_TERM_COUNT',
        count: liveTerms.length
      }).catch(() => {});

      if (currentTab === 'live') {
        renderBody();
      } else {
        const liveTab = document.getElementById('podhelp-tab-live');
        if (liveTab) liveTab.textContent = `Live Terms (${liveTerms.length})`;
      }
    });
  }

  // ---------- YouTube Caption / Transcript Extraction ----------
  async function loadYouTubeTranscript(videoId) {
    transcriptSegments = [];
    lastProcessedSegmentIdx = -1;
    if (!videoId) return false;

    try {
      let tracks = null;

      // 1. Check inline scripts already on the page first
      for (const script of document.querySelectorAll('script')) {
        if (script.textContent && script.textContent.includes('"captionTracks":')) {
          tracks = extractJsonArray(script.textContent, '"captionTracks":');
          if (tracks && tracks.length > 0) break;
        }
      }

      // 2. Fallback: fetch the watch page HTML
      if (!tracks || tracks.length === 0) {
        const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`);
        const html = await res.text();
        tracks = extractJsonArray(html, '"captionTracks":');
      }

      if (!Array.isArray(tracks) || tracks.length === 0) return false;

      const preferred =
        tracks.find((t) => t.languageCode === 'en' && t.kind !== 'asr') ||
        tracks.find((t) => t.languageCode === 'en') ||
        tracks.find((t) => t.languageCode?.startsWith('en')) ||
        tracks[0];

      if (!preferred?.baseUrl) return false;

      const trackUrl = `${preferred.baseUrl}&fmt=json3`;
      const trackRes = await fetch(trackUrl);
      const trackJson = await trackRes.json();

      const events = trackJson?.events || [];
      for (const ev of events) {
        if (!ev.segs) continue;
        const text = ev.segs.map((s) => s.utf8 || '').join('').replace(/\n/g, ' ').trim();
        if (!text) continue;
        const startSec = (ev.tStartMs || 0) / 1000;
        const endSec = startSec + (ev.dDurationMs || 3000) / 1000;
        transcriptSegments.push({ startSec, endSec, text });
      }
      return transcriptSegments.length > 0;
    } catch (err) {
      console.warn('[PodHelp] Transcript load fallback to DOM captions:', err);
      return false;
    }
  }

  function startTranscriptSync() {
    stopTranscriptSync();
    syncTimer = setInterval(() => {
      if (!settings.enabled || settings.mode !== 'auto') return;
      const video = document.querySelector('video');
      if (!video) return;

      if (video.paused) {
        updateStatusUI('Paused', true);
        return;
      }

      if (transcriptSegments.length > 0) {
        updateStatusUI('Listening • Transcript', false);
        const now = video.currentTime;
        for (let i = 0; i < transcriptSegments.length; i++) {
          const seg = transcriptSegments[i];
          if (now >= seg.startSec - 0.3 && now <= seg.endSec + 0.5) {
            if (i !== lastProcessedSegmentIdx) {
              lastProcessedSegmentIdx = i;
              processSpokenText(seg.text, seg.startSec);
            }
            break;
          }
        }
      }
    }, 300);
  }

  function stopTranscriptSync() {
    if (syncTimer) {
      clearInterval(syncTimer);
      syncTimer = null;
    }
  }

  function startCaptionDOMObserver() {
    stopCaptionDOMObserver();
    const checkDOM = () => {
      if (!settings.enabled || settings.mode !== 'auto') return;
      if (transcriptSegments.length > 0) return;
      const segments = document.querySelectorAll('.ytp-caption-segment');
      if (segments.length > 0) {
        updateStatusUI('Listening • Captions', false);
        const text = Array.from(segments).map((s) => s.textContent).join(' ').trim();
        const video = document.querySelector('video');
        processSpokenText(text, video ? video.currentTime : undefined);
      }
    };

    captionObserver = new MutationObserver(checkDOM);
    captionObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function stopCaptionDOMObserver() {
    if (captionObserver) {
      captionObserver.disconnect();
      captionObserver = null;
    }
  }

  // ---------- Mic Mode (Web Speech API) ----------
  function startMicRecognition() {
    stopMicRecognition();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      updateStatusUI('Mic unsupported', true);
      updateHearingUI('SpeechRecognition API not available in this browser.');
      return;
    }

    recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => updateStatusUI('Listening • Mic', false);
    recognition.onresult = (event) => {
      let latestChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        latestChunk += event.results[i][0].transcript + ' ';
      }
      const video = document.querySelector('video');
      processSpokenText(latestChunk.trim(), video ? video.currentTime : undefined);
    };
    recognition.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        updateStatusUI('Mic blocked', true);
      }
    };
    recognition.onend = () => {
      if (settings.enabled && settings.mode === 'mic') {
        try {
          recognition.start();
        } catch {
          // Ignore restart race
        }
      }
    };

    try {
      recognition.start();
    } catch {
      updateStatusUI('Mic blocked', true);
    }
  }

  function stopMicRecognition() {
    if (recognition) {
      try {
        recognition.onend = null;
        recognition.stop();
      } catch {
        // Ignore
      }
      recognition = null;
    }
  }

  // ---------- Lifecycle ----------
  function getVideoIdFromUrl() {
    const url = new URL(window.location.href);
    if (url.pathname === '/watch') {
      return url.searchParams.get('v');
    }
    return null;
  }

  async function applyState() {
    const videoId = getVideoIdFromUrl();
    const panel = ensurePanel();

    if (!settings.enabled || !videoId) {
      panel.classList.add('podhelp-hidden');
      stopTranscriptSync();
      stopCaptionDOMObserver();
      stopMicRecognition();
      return;
    }

    panel.classList.remove('podhelp-hidden');

    if (videoId !== currentVideoId) {
      currentVideoId = videoId;
      liveTerms = [];
      attemptedWords = new Set();
      lastHeardText = '';
      updateHearingUI('Connecting to podcast audio/captions…');
      renderBody();
      if (settings.mode === 'auto') {
        const loaded = await loadYouTubeTranscript(videoId);
        if (!loaded) {
          updateStatusUI('Captions Mode', false);
          updateHearingUI('Turn on YouTube CC (captions) or switch to Mic mode.');
        }
      }
    } else {
      renderBody();
    }

    if (settings.mode === 'mic') {
      stopTranscriptSync();
      stopCaptionDOMObserver();
      startMicRecognition();
    } else {
      stopMicRecognition();
      if (transcriptSegments.length === 0) {
        await loadYouTubeTranscript(videoId);
      }
      startTranscriptSync();
      startCaptionDOMObserver();
    }
  }

  async function init() {
    await loadSettings();
    await applyState();

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if (changes.enabled) settings.enabled = Boolean(changes.enabled.newValue);
      if (changes.mode) settings.mode = changes.mode.newValue || 'auto';
      if (changes.savedDictionary) {
        settings.savedDictionary = Array.isArray(changes.savedDictionary.newValue)
          ? changes.savedDictionary.newValue
          : [];
        if (currentTab === 'dictionary') renderBody();
        else {
          const dictTab = document.getElementById('podhelp-tab-dict');
          if (dictTab) dictTab.textContent = `Saved Dictionary (${settings.savedDictionary.length})`;
        }
        return;
      }
      applyState();
    });

    window.addEventListener('yt-navigate-finish', () => {
      applyState();
    });
  }

  init();
})();
