// Provider adapter: abstracts suggestion backends (on-device, self-host, heuristic/autocomplete)
// Optional self-host endpoint can be provided via `config.js` by exporting `SELFHOST_API_URL`.
import { SELFHOST_API_URL } from '../config.js';
import * as wasmAdapter from './wasm-adapter.js';
import xbrowser from '../lib/xbrowser.js';

async function callSelfHost(prompt) {
  if (!SELFHOST_API_URL || !SELFHOST_API_URL.trim()) throw new Error('No SELFHOST_API_URL configured');
  const base = SELFHOST_API_URL.trim().replace(/\/+$/,'');
  // Candidate endpoint paths to try when the configured URL appears to be a base URL
  const candidatePaths = ['', '/generate', '/api/generate', '/api/v1/generate', '/v1/generate', '/api/text-generation', '/api/completions', '/completions', '/generate_text'];

  // Payload variants for different servers
  const payloadVariants = [
    { prompt },
    { input: prompt },
    { text: prompt },
    { context: prompt },
    { messages: [{ role: 'user', content: prompt }] }
  ];

  // Try the provided URL directly first (it might include a path)
  const tryUrls = [base];
  // If base looks like a root (no path), append candidate paths
  if (!/\/.+/.test(SELFHOST_API_URL.replace(/^https?:\/\//,'')) || !base.match(/\/.+/)) {
    candidatePaths.forEach(p => tryUrls.push(base + p));
  } else if (base.indexOf('/') === base.indexOf('//') + 2) {
    // If base contains only host and maybe port, also append paths
    candidatePaths.forEach(p => tryUrls.push(base + p));
  }

  // Helper to interpret various response shapes
  function extractTextFromResponseBody(body) {
    if (!body) return null;
    if (typeof body === 'string') return body;
    if (body.generated_text) return body.generated_text;
    if (body.text) return body.text;
    if (body.result && typeof body.result === 'string') return body.result;
    if (body.choices && Array.isArray(body.choices) && body.choices[0]) {
      const c = body.choices[0];
      if (typeof c === 'string') return c;
      if (c.text) return c.text;
      if (c.message && c.message.content) return c.message.content;
    }
    // Fall back to JSON string
    try { return JSON.stringify(body); } catch (e) { return null; }
  }

  let lastErr = null;
  for (const url of tryUrls) {
    for (const payload of payloadVariants) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (!resp.ok) {
          lastErr = new Error(`Self-host returned ${resp.status} for ${url}`);
          continue;
        }
        // Try to parse JSON; if it fails, try text
        let body;
        const contentType = resp.headers.get('content-type') || '';
        if (contentType.includes('application/json')) body = await resp.json();
        else body = await resp.text();
        const extracted = extractTextFromResponseBody(body);
        if (extracted) return extracted;
      } catch (e) {
        lastErr = e;
        continue;
      }
    }
  }
  console.error('Self-host LLM call failed:', lastErr);
  throw lastErr || new Error('Self-host LLM call failed');
}

// Lightweight ping / health check: test SELFHOST_API_URL for reachability
async function pingSelfHost() {
  if (!SELFHOST_API_URL || !SELFHOST_API_URL.trim()) return false;
  try {
    const url = SELFHOST_API_URL.trim().replace(/\/+$/,'');
    // try common health endpoints
    const candidates = [url, url + '/health', url + '/api/health', url + '/v1/health'];
    for (const u of candidates) {
      try {
        const resp = await fetch(u, { method: 'GET' });
        if (resp.ok) return true;
      } catch (e) { /* ignore */ }
    }
  } catch (e) { /* ignore */ }
  return false;
}

export async function isSelfHostAvailable() {
  return await pingSelfHost();
}

export async function isWasmRuntimeAvailable() {
  try {
    // honor demo runtime flag in storage
    try {
      const items = await xbrowser.getStorage(['qc_demo_runtime']);
      if (items && items.qc_demo_runtime) return true;
    } catch (e) { /* ignore storage errors */ }
    return await wasmAdapter.isWasmAvailable();
  } catch (e) { return false; }
}

// Autocomplete helper (Google public endpoint)
export async function getAutocompleteSuggestions(query) {
  // simple TTL cache for autocomplete
  try {
    const CACHE_TTL = 1000 * 60 * 10; // 10 minutes
    if (!globalThis.__qc_autocomplete_cache) globalThis.__qc_autocomplete_cache = new Map();
    const cache = globalThis.__qc_autocomplete_cache;
    const key = `ac:${query}`;
    const now = Date.now();
    if (cache.has(key)) {
      const { ts, value } = cache.get(key);
      if (now - ts < CACHE_TTL) return value;
    }
    const url = `https://www.google.com/complete/search?client=firefox&q=${encodeURIComponent(query)}`;
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    const suggestions = Array.isArray(data) && Array.isArray(data[1]) ? data[1] : [];
    try {
      cache.set(key, { ts: now, value: suggestions });
      // simple eviction: keep map size under limit
      const MAX_ENTRIES = 200;
      if (cache.size > MAX_ENTRIES) {
        // delete oldest entry
        const firstKey = cache.keys().next().value;
        try { cache.delete(firstKey); } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore cache set errors */ }
    return suggestions;
  } catch (e) {
    console.warn('Autocomplete lookup failed:', e);
    return [];
  }
}

export function generateHeuristicExpansions(query) {
  const templates = [
    `history of ${query}`,
    `origin of ${query}`,
    `introduction to ${query}`,
    `key figures in ${query}`,
    `common misconceptions about ${query}`,
    `how ${query} works`,
    `applications of ${query}`
  ];
  return templates;
}

export function categorizeSuggestions(rawSuggestions, originalQuery) {
  const deep = new Set();
  const broad = new Set();
  const practical = new Set();

  rawSuggestions.forEach(s => {
    const sLower = (s || '').toLowerCase();
    if (!sLower) return;
    if (sLower.startsWith(originalQuery.toLowerCase()) || /details|deep|analysis|history|origin|biography/.test(sLower)) deep.add(s);
    else if (/overview|introduction|what is|meaning of|basics|background/.test(sLower)) broad.add(s);
    else if (/how to|tutorial|examples|use|application|apply|guide|tips/.test(sLower)) practical.add(s);
    else {
      const originalTokens = new Set(originalQuery.toLowerCase().split(/\s+/));
      const sTokens = sLower.split(/\s+/);
      const extra = sTokens.filter(t => !originalTokens.has(t));
      if (extra.length > 0) broad.add(s);
      else deep.add(s);
    }
  });

  return {
    'Deepen_the_Topic': Array.from(deep).slice(0, 5),
    'Broaden_the_Topic': Array.from(broad).slice(0, 5),
    'Practical_Application': Array.from(practical).slice(0, 5)
  };
}

// Extract JSON object from LLM response
function extractJson(str) {
  const match = (str || '').match(/\{[\s\S]*\}/);
  if (match) {
    try { return JSON.parse(match[0]); } catch (e) { /* fallthrough */ }
  }
  return null;
}

// Main exported function: getSuggestions
export async function getSuggestions(query, opts = { provider: 'auto' }) {
  // Try on-device LLM if available
  if (opts.provider === 'local' || opts.provider === 'auto') {
    if ('LanguageModel' in self) {
      try {
        if (await LanguageModel.availability() === 'available') {
          const prompt = `You are a helpful research assistant. A user has just searched for: "${query}". Based on this query, generate 3-5 potential next search queries. Categorize them into \"Deepen the Topic\", \"Broaden the Topic\", and \"Practical Application\". Provide the output as a clean JSON object ONLY.`;
          const session = await LanguageModel.create();
          const resultText = await session.prompt(prompt);
          session.destroy();
          const parsed = extractJson(resultText);
          if (parsed) return parsed;
        }
      } catch (e) {
        console.warn('On-device model failed inside adapter:', e);
      }
    }
    // Try in-browser WASM runtime (model bundled in extension)
    try {
      if (await wasmAdapter.isWasmAvailable()) {
        const prompt = `You are a helpful research assistant. A user has just searched for: \"${query}\". Based on this query, generate 3-5 potential next search queries in JSON object form categorized as: { \"Deepen the Topic\": [...], \"Broaden the Topic\": [...], \"Practical_Application\": [...] }. Only return the JSON.`;
        const resp = await wasmAdapter.generateFromWasm(prompt, { max_new_tokens: 256 });
        const parsed = extractJson(resp);
        if (parsed) return parsed;
      }
    } catch (e) {
      console.warn('WASM adapter failed:', e);
    }
  }

  // Try self-host LLM if requested or auto and SELFHOST_API_URL is configured
  if ((opts.provider === 'selfhost' || opts.provider === 'auto') && typeof SELFHOST_API_URL === 'string' && SELFHOST_API_URL.trim()) {
    try {
      const healthy = await pingSelfHost();
      if (!healthy) throw new Error('Self-host endpoint not reachable');
      const hostPrompt = `You are a helpful research assistant. A user has just searched for: "${query}". Based on this query, generate 3-5 potential next search queries in JSON object form categorized as: { "Deepen the Topic": [...], "Broaden the Topic": [...], "Practical_Application": [...] }. Only return the JSON.`;
      // rate limiting: ensure we don't call host too frequently
      if (!globalThis.__qc_cloud_last_call) globalThis.__qc_cloud_last_call = 0;
      const MIN_INTERVAL = 500; // ms between calls
      const since = Date.now() - globalThis.__qc_cloud_last_call;
      if (since < MIN_INTERVAL) await new Promise(r => setTimeout(r, MIN_INTERVAL - since));
      let attempts = 0;
      let lastErr = null;
      while (attempts < 3) {
        try {
          globalThis.__qc_cloud_last_call = Date.now();
          const resultText = await callSelfHost(hostPrompt);
          const parsed = extractJson(resultText);
          if (parsed) return parsed;
          break;
        } catch (err) {
          lastErr = err;
          attempts++;
          const backoff = 200 * Math.pow(2, attempts);
          await new Promise(r => setTimeout(r, backoff));
        }
      }
      if (lastErr) console.warn('Self-host adapter final error:', lastErr);
    } catch (e) {
      console.warn('Self-host adapter failed:', e);
    }
  }

  // Final fallback: heuristics + autocomplete
  const ac = await getAutocompleteSuggestions(query);
  const heuristics = generateHeuristicExpansions(query);
  const combined = Array.from(new Set([...(ac || []), ...heuristics]));
  return categorizeSuggestions(combined, query);
}

// General text generation function for summaries/explanations
export async function generateText(prompt, opts = { provider: 'auto' }) {
  // Try on-device APIs if available
  if (opts.provider === 'local' || opts.provider === 'auto') {
    if ('LanguageModel' in self) {
      try {
        if (await LanguageModel.availability() === 'available') {
          const session = await LanguageModel.create();
          const resultText = await session.prompt(prompt);
          session.destroy();
          return resultText;
        }
      } catch (e) { console.warn('On-device generate failed:', e); }
    }
    // Try in-browser WASM runtime
    try {
      if (await wasmAdapter.isWasmAvailable()) {
        const resp = await wasmAdapter.generateFromWasm(prompt, opts);
        if (resp) return resp;
      }
    } catch (e) { console.warn('WASM generate failed:', e); }
  }

  // Try self-host
  if ((opts.provider === 'selfhost' || opts.provider === 'auto') && typeof SELFHOST_API_URL === 'string' && SELFHOST_API_URL.trim()) {
    try {
      const healthy = await pingSelfHost();
      if (!healthy) throw new Error('Self-host endpoint not reachable');
      const attempts = 3;
      for (let i = 0; i < attempts; i++) {
        try {
          const resultText = await callSelfHost(prompt);
          if (resultText) return resultText;
        } catch (e) { if (i === attempts - 1) throw e; await new Promise(r => setTimeout(r, 200 * Math.pow(2, i))); }
      }
    } catch (e) { console.warn('Self-host generate failed:', e); }
  }

  // Final fallback: simple deterministic summarizer / echo
  try {
    // If prompt contains a long text, return short bullet summary using simple heuristics
    const textMatch = prompt.match(/(?:Summary of|the following text|text:)([\s\S]{50,})/i);
    if (textMatch) {
      const body = textMatch[1].trim().slice(0, 2000);
      const sentences = body.split(/[\.\!\?]\s+/).slice(0,5);
      return sentences.map(s => `* ${s.trim()}`).join('\n');
    }
  } catch (e) { /* ignore */ }

  return 'No generation available.';
}
