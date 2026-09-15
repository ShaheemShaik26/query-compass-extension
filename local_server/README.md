Local LLM inference server

This folder contains a minimal FastAPI server that uses Hugging Face Transformers to
serve the `google/gemma-3-270m` model locally. It exposes a plain `/generate` endpoint
that accepts flexible JSON payloads (e.g. `{ "prompt": "..." }` or `{ "input": "..." }`
or `{ "messages": [...] }`). The extension's `SELFHOST_API_URL` in `config.js` is set
to `http://localhost:8000/generate` by default.

Quick start

1. Create and activate a Python virtual environment (recommended):

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

2. Install dependencies:

```powershell
python -m pip install --upgrade pip setuptools wheel
python -m pip install --prefer-binary -r requirements.txt
```

3. Run the server:

```powershell
python app.py
# or
uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

Notes
- The first run will download the model from the Hugging Face Hub; this requires internet.
- On machines with a GPU and a proper PyTorch CUDA install, `device_map='auto'` will try
  to place the model on the GPU. For CPU-only machines, expect slower generation.
- If the model requires authentication in future, configure your HF token locally
  or pre-download model files and pass the local folder path as `model` in the request.
