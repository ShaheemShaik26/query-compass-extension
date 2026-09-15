// Minimal WASM adapter scaffold.
// Purpose: load a browser-embedded WASM LLM runtime and model placed inside the extension
// The adapter expects the extension to include a runtime script (RUNTIME_SCRIPT_PATH)
// and a model binary at MODEL_PATH (both configured in `config.js`).

import { MODEL_PATH, RUNTIME_SCRIPT_PATH } from '../config.js';

let _runtime = null;
let _modelLoaded = false;

export async function isWasmAvailable() {
  try {
    if (!MODEL_PATH || !RUNTIME_SCRIPT_PATH) return false;
    // quick existence check by attempting to fetch the model file from the extension
    const modelUrl = (self.chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL(MODEL_PATH.replace(/^\/+/, '')) : MODEL_PATH;
    const r = await fetch(modelUrl, { method: 'HEAD' });
    return r.ok;
  } catch (e) {
    return false;
  }
}

export async function loadWasmRuntime() {
  if (_runtime) return _runtime;
  // Try configured runtime path first, otherwise fall back to bundled demo runtime
  try {
    if (RUNTIME_SCRIPT_PATH) {
      const runtimeUrl = (self.chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL(RUNTIME_SCRIPT_PATH.replace(/^\/+/, '')) : RUNTIME_SCRIPT_PATH;
      const mod = await import(runtimeUrl);
      if (mod && typeof mod.createRuntime === 'function') {
        _runtime = await mod.createRuntime();
        return _runtime;
      }
      throw new Error('Runtime module missing createRuntime export');
    }
    // Fallback: use bundled demo runtime
    const demoUrl = (self.chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL('vendor/demo_runtime.js') : './vendor/demo_runtime.js';
    const demoMod = await import(demoUrl);
    if (demoMod && typeof demoMod.createRuntime === 'function') {
      _runtime = await demoMod.createRuntime();
      return _runtime;
    }
    throw new Error('No WASM runtime available');
  } catch (e) {
    console.error('Failed to load WASM runtime:', e);
    throw e;
  }
}

export async function loadModel() {
  if (_modelLoaded) return true;
  const runtime = await loadWasmRuntime();
  if (!MODEL_PATH) {
    let demoEnabled = false;
    try {
      const items = await (await import('../lib/xbrowser.js')).default.getStorage(['qc_demo_runtime']);
      demoEnabled = !!(items && items.qc_demo_runtime);
    } catch (e) { /* ignore storage errors */ }
    if (!demoEnabled) throw new Error('No MODEL_PATH configured');
    _modelLoaded = true;
    return true;
  }
  const modelUrl = (self.chrome && chrome.runtime && chrome.runtime.getURL) ? chrome.runtime.getURL(MODEL_PATH.replace(/^\/+/, '')) : MODEL_PATH;
  try {
    await runtime.loadModel(modelUrl);
    _modelLoaded = true;
    return true;
  } catch (e) {
    console.error('Failed to load WASM model:', e);
    throw e;
  }
}

export async function generateFromWasm(prompt, opts = {}) {
  if (!await isWasmAvailable()) throw new Error('WASM model/runtime not available');
  await loadModel();
  if (!_runtime) throw new Error('Runtime not initialized');
  // runtime.generate should return text response; exact signature depends on the bundled runtime
  return await _runtime.generate(prompt, opts);
}
