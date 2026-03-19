// To use this extension, rename this file to 'config.js'
// and optionally set `SELFHOST_API_URL` to point to a locally-hosted LLM inference endpoint
// Example (self-host running on localhost):
// export const SELFHOST_API_URL = 'http://localhost:8080/generate'
// If you prefer zero-cloud usage, leave this unset and the extension will use heuristics + autocomplete only.
export const SELFHOST_API_URL = '';
// Optional in-browser WASM model support — place runtime and model inside the extension
// If you want the extension to run a model entirely inside the browser, add the
// runtime and model files to the extension and set MODEL_PATH to the relative
// extension path (e.g., '/models/ggml-model-q4_0.bin'). You may also provide a
// `RUNTIME_SCRIPT_PATH` pointing to a JS/WASM runtime in `vendor/` if needed.
export const MODEL_PATH = ''; // e.g. '/models/ggml-small.bin'
export const RUNTIME_SCRIPT_PATH = ''; // e.g. '/vendor/llama_wasm_runtime.js'

