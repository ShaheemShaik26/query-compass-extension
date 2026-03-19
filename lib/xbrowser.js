// Minimal cross-browser wrapper for `chrome` / `browser` differences
const target = (typeof browser !== 'undefined') ? browser : (typeof chrome !== 'undefined' ? chrome : null);

export async function getStorage(keys) {
  if (!target || !target.storage) return {};
  return new Promise((res) => {
    // prefer sync, fallback to local
    const store = target.storage && target.storage.sync ? target.storage.sync : target.storage.local;
    store.get(keys, (items) => res(items));
  });
}

export async function setStorage(items) {
  if (!target || !target.storage) return;
  return new Promise((res) => {
    const store = target.storage && target.storage.sync ? target.storage.sync : target.storage.local;
    store.set(items, () => res());
  });
}

export function sendMessageToTab(tabId, message) {
  try {
    if (target && target.tabs && target.tabs.sendMessage) {
      target.tabs.sendMessage(tabId, message);
    }
  } catch (e) { console.warn('sendMessageToTab failed', e); }
}

// Runtime messaging wrapper used by content scripts to message the background/service worker
export function sendRuntimeMessage(message, callback) {
  try {
    if (!target || !target.runtime) return;
    if (typeof callback === 'function') {
      // callback-style
      if (target.runtime.sendMessage.length === 2) {
        // some polyfills expose (message, callback)
        target.runtime.sendMessage(message, callback);
      } else {
        // Promise-style (browser.runtime)
        target.runtime.sendMessage(message).then((resp) => callback(resp)).catch(() => callback(null));
      }
    } else {
      // fire-and-forget
      try { target.runtime.sendMessage(message); } catch (e) { /* ignore */ }
    }
  } catch (e) { console.warn('sendRuntimeMessage failed', e); }
}

export function onRuntimeMessage(listener) {
  try {
    if (!target || !target.runtime) return;
    if (target.runtime.onMessage && target.runtime.onMessage.addListener) {
      target.runtime.onMessage.addListener(listener);
    }
  } catch (e) { console.warn('onRuntimeMessage failed', e); }
}

export default { getStorage, setStorage, sendMessageToTab };
