Local LLM (self-host) guide
=============================

This extension supports a local/self-hosted LLM inference endpoint via the `SELFHOST_API_URL` value in `config.js`.
The adapter will try to use an on-device `LanguageModel` API (if available in-browser), then call your self-host endpoint, and finally fall back to heuristics + autocomplete.

Recommended approach (best balance of autonomy and quality)
- Run a local REST-based inference server on the user's machine (Windows/macOS/Linux).
- Use a quantized GGML model (7B or 13B) for decent quality with modest hardware.
- Point `SELFHOST_API_URL` to the server's HTTP endpoint (e.g., `http://127.0.0.1:5000/generate`).

Common server projects
- text-generation-webui (oobabooga): a popular Python UI/REST server for many GGML-backed models. Good balance and easy model swapping.
- llama.cpp + server wrappers: very efficient C++ inference (CPU) with several small REST wrappers available.

High-level steps (Windows PowerShell)
1. Install Python 3.10+ and Git.
2. Clone the web UI (example):

   git clone https://github.com/oobabooga/text-generation-webui.git
   cd text-generation-webui

3. Create a virtualenv and install requirements:

   python -m venv venv
   .\venv\Scripts\Activate.ps1
   pip install -r requirements.txt

4. Download a GGML quantized model (7B recommended for desktop CPUs). Place it in the `models/` folder following the project's instructions.
5. Start the server (project-specific command). For many web UIs it's something like:

   python server.py --model models/<your-model>

6. Point `SELFHOST_API_URL` in `config.js` to your server endpoint (example: `http://127.0.0.1:5000/api/generate` or `http://127.0.0.1:5000/generate`).

Notes and tips
- Model weights are large; downloading may take time and disk space (hundreds of MB to multiple GB).
- CPU-only inference on a single core will be slow. Multi-core or GPU (if available) provides a much better experience.
- The adapter in this repo will try a set of common endpoints and payload shapes. If your server exposes a non-standard path, set `SELFHOST_API_URL` to the full path.

Security
- Running a local server binds a port on localhost. For safety, prefer binding to `127.0.0.1` and avoid exposing it publicly.

Further reading
- text-generation-webui: https://github.com/oobabooga/text-generation-webui
- llama.cpp: https://github.com/ggerganov/llama.cpp
