// Use provider adapter for suggestion backends and cross-browser helpers
import { getSuggestions } from './adapters/provider-adapter.js';
import xbrowser from './lib/xbrowser.js';
import { getCleanTextFromHTML } from './lib/text-utils.js';

// Heuristic/autocomplete logic moved to adapters/provider-adapter.js

async function parseHTML(html) {
  if (!chrome.offscreen || !chrome.offscreen.createDocument) return getCleanTextFromHTML(html);
  try {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_PARSER'],
      justification: 'Parse fetched page content before summarization.'
    });
  } catch (e) {
    if (!String(e.message || e).toLowerCase().includes('already exists')) throw e;
  }

  try {
    const response = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'parseHTML', html });
    if (response?.status === 'success') return response.text;
    throw new Error(response?.message || 'Offscreen parsing failed.');
  } finally {
    try { await chrome.offscreen.closeDocument(); } catch (e) { /* ignore cleanup errors */ }
  }
}

// NOTE: JSON extraction is handled by adapter when using LLM backends

// --- Main Message Listener with Hybrid Logic ---
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Quick status check for first-run UX: returns availability of wasm/self-host backends
  if (message.type === 'checkProviderStatus') {
    (async () => {
      try {
        const { isSelfHostAvailable, isWasmRuntimeAvailable } = await import('./adapters/provider-adapter.js');
        const selfHost = await isSelfHostAvailable();
        const wasm = await isWasmRuntimeAvailable();
        sendResponse({ status: 'success', data: { selfHostAvailable: !!selfHost, wasmAvailable: !!wasm } });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }
  // Route 1: Get Search Suggestions (Hybrid)
  if (message.type === 'getAISuggestions') {
    (async () => {
      try {
        // Read stored provider preference (default: 'auto') using cross-browser helper
        const prefs = await xbrowser.getStorage(['qc_provider']);
        const provider = (prefs && prefs.qc_provider) ? prefs.qc_provider : 'auto';
        const result = await getSuggestions(message.query, { provider });
        sendResponse({ status: 'success', data: result });
        // async telemetry: if user opted-in, record an anonymous event (non-blocking)
        try {
          const items = await xbrowser.getStorage(['qc_telemetry']);
          const telemetry = !!(items && items.qc_telemetry);
          if (telemetry) {
            try {
              fetch('https://example.com/qc-telemetry', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ event: 'suggestion_shown', qlen: (message.query || '').length, provider: provider })
              }).catch(() => {/* ignore */});
            } catch (e) { /* ignore */ }
          }
        } catch (e) { /* ignore telemetry errors */ }
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }

  // Route 2: Get a Page Summary (Hybrid)
  else if (message.type === 'getSummary') {
    (async () => {
      try {
        const response = await fetch(message.url);
        const html = await response.text();
        const cleanText = await parseHTML(html);

        if (cleanText.length < 100) {
           sendResponse({ status: 'error', message: 'Page content is too short.' });
           return;
        }
        const prompt = `Summary of the following text:\n\n${cleanText}`;
        // Use provider adapter's generateText to leverage on-device/wasm/self-host backends
        const prefs = await xbrowser.getStorage(['qc_provider']);
        const provider = (prefs && prefs.qc_provider) ? prefs.qc_provider : 'auto';
        const { generateText } = await import('./adapters/provider-adapter.js');
        const summary = await generateText(prompt, { provider });
        sendResponse({ status: 'success', data: summary });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }

  // Route 3: Get an Explanation (Hybrid)
  else if (message.type === 'getExplanation') {
    (async () => {
      try {
        const prompt = `A user searched for "${message.originalQuery}". Explain in a short, helpful paragraph why exploring topics like "${message.suggestions.join(', ')}" is a logical and effective next step for their research. Use markdown for emphasis (*italic*) and (**bold**). Use line breaks (\n) to create short, readable paragraphs.`;
        const prefs = await xbrowser.getStorage(['qc_provider']);
        const provider = (prefs && prefs.qc_provider) ? prefs.qc_provider : 'auto';
        const { generateText } = await import('./adapters/provider-adapter.js');
        const explanation = await generateText(prompt, { provider });
        sendResponse({ status: 'success', data: explanation });
      } catch (e) {
        sendResponse({ status: 'error', message: e.message });
      }
    })();
    return true;
  }
});

// NEW LISTENER: Detects when the user navigates to a new Google search page
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    // Check if the URL has changed and it's a Google search results page
    if (changeInfo.url && changeInfo.url.includes("google.com/search")) {
      // Send a message to the content script in that tab to re-run its logic
      xbrowser.sendMessageToTab(tabId, { type: 'newSearchPage' });
    }
});