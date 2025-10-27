chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.target === 'offscreen' && message.type === 'parseHTML') {
    const doc = new DOMParser().parseFromString(message.html, 'text/html');
    const article = doc.querySelector('article') || doc.querySelector('main') || doc.body;
    sendResponse(article.innerText);
    return true; // Keep the message channel open for the async response
  }
});