Query Compass
===============

Query Compass is a browser extension that suggests the next logical searches for a topic, summarizes pages, and explains research paths.

Key ideas
---------
- Privacy-first, local-first: no paid cloud API keys are required — the extension works with deterministic heuristics and autocomplete if no local model is available.
- High-quality local models: for genuine LLM-quality, run an open-source local inference server (text-generation-webui / llama.cpp) or provide an in-extension WASM runtime and quantized model.
- Progressive enhancement: the adapter tries on-device browser APIs → in-extension WASM/demo runtime → self-host HTTP endpoint → heuristics/autocomplete.

What this repository contains
----------------------------
- `content.js` — UI injection, settings modal, setup guidance, summarization buttons, keyboard navigation and mobile placement logic.
- `service-worker.js` — background routing, generation orchestration, summary/explanation endpoints.
- `adapters/provider-adapter.js` — central backend adapter that tries multiple backends and provides `getSuggestions()` and `generateText()`.
- `adapters/wasm-adapter.js` — runtime loader and model interface (scaffold + fallback to bundled demo runtime).
- `vendor/demo_runtime.js` — tiny deterministic runtime included to demo end-to-end behavior without large model files.
- `lib/xbrowser.js` — cross-browser storage/runtime/tabs wrappers.
- `offscreen.js` — safe page parsing for summaries.
- `config.example.js` / `config.js` — configuration placeholders: `SELFHOST_API_URL`, `MODEL_PATH`, `RUNTIME_SCRIPT_PATH`.
- `docker-compose.yml` and `scripts/` — helpers for running a local inference server and downloading model binaries.

High-level features implemented
-----------------------------
- Pluggable provider adapter: attempts on-device, in-extension WASM, self-host HTTP, then heuristics.
- Robust self-host client: tries common endpoint paths and payload shapes; handles common response formats; includes a health check.
- Docker Compose & PowerShell helpers for `text-generation-webui` to run a local model server (recommended for best quality).
- `download_model.ps1` helper to fetch model binaries into `./models` for local server use.
- Bundled demo runtime (`vendor/demo_runtime.js`) for immediate end-to-end demo without requiring model downloads.
- UI: small fixed box on desktop; inline insertion under search form on mobile; keyboard and ARIA accessibility; settings modal.
- Fallback heuristics + Google autocomplete to keep the extension functional without any LLMs.

Quick developer setup
---------------------
1. Install dev dependencies:

```bash
npm install
```

2. Run the unit tests:

```bash
npm test
```

3. Run the browser smoke test to open a Google search page with the extension loaded:

```bash
npm run test:integration
```

Local model setup (recommended)
--------------------------------
The extension is designed to work with a local model server. The repo includes a Python FastAPI server in `local_server/` that serves a Hugging Face model locally.

1. Create and activate a virtual environment:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

2. Install the server dependencies:

```powershell
python -m pip install --upgrade pip setuptools wheel
python -m pip install --prefer-binary -r local_server/requirements.txt
```

3. Start the local server:

```powershell
cd local_server
python app.py
```

4. Keep `config.js` pointing to the local endpoint:

```js
export const SELFHOST_API_URL = 'http://localhost:8000/generate';
```

5. Reload the unpacked extension in the browser and search on Google.

In-extension demo runtime (immediate demo)
-----------------------------------------
If you want to try the extension immediately without large model files, enable the demo runtime (Settings or the setup panel). The demo runtime is a deterministic template-based generator included in `vendor/demo_runtime.js`. It is only for demonstration and testing — not production-quality.

Technical notes
---------------
- `adapters/provider-adapter.js` provides `getSuggestions(query, opts)` and `generateText(prompt, opts)`. The latter is used by `service-worker.js` to implement summarization and explanations.
- The WASM adapter (`adapters/wasm-adapter.js`) expects `RUNTIME_SCRIPT_PATH` and `MODEL_PATH` in `config.js` when using a real WASM/WebGPU runtime. If not provided, it will fallback to the bundled demo runtime.
- The self-host caller (`callSelfHost`) tries multiple candidate paths and payload shapes (e.g., `{prompt}`, `{input}`, OpenAI-like `{messages: [...]}`) and attempts to extract text from common response shapes.

Security & privacy
------------------
- The extension does not require external cloud API keys to work; it will fall back to heuristics if no local model is available.
- If you run a local server, prefer `127.0.0.1` binding and do not expose it publicly.
- Telemetry is opt-in and anonymous; disable in the Settings modal to prevent telemetry pings.

Development, packaging, and store notes
-------------------------------------
- Bundling real model weights inside the published extension is impractical and likely to exceed store size limits. The recommended distribution is the extension code plus clear instructions for users to run a local model server or enable the demo runtime.
- For packaging and publishing, ensure you document any third-party models and their licenses in `vendor/` or `docs/`.

Contributing
------------
PRs and issues welcome. If you add support for additional runtimes or automated model installers, add clear README notes describing licensing and download sources.

Contact
-------
Repository: https://github.com/ShaheemShaik26/query-compass-extension
Maintainer: ShaheemShaik26 — shaheemtajshaik137@gmail.com

License
-------
MIT-style. Add or modify `LICENSE` as needed before publishing.
