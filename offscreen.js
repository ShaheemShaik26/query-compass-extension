chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target === 'offscreen' && message.type === 'parseHTML') {
    try {
      const doc = new DOMParser().parseFromString(message.html || '', 'text/html');
      const article = doc.querySelector('article') || doc.querySelector('main') || doc.body || document.createElement('div');
      let text = article.innerText || '';
      // Trim excessive whitespace
      text = text.replace(/\s{2,}/g, ' ').trim();
      // Limit length to avoid huge transfers to the service worker/LLM
      const MAX_CHARS = 120000; // 120k chars
      if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS) + '\n\n[Content truncated]';
      sendResponse({ status: 'success', text });
    } catch (e) {
      console.error('Offscreen parsing error:', e);
      sendResponse({ status: 'error', message: e.message });
    }
    return true; // Keep the message channel open for async response
  }
});