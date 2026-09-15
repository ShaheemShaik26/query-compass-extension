from fastapi import FastAPI, Request
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import uvicorn

app = FastAPI(title="Local LLM Inference Server")

# Allow extension and local pages to call this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class GenerateRequest(BaseModel):
    prompt: str | None = None
    input: str | None = None
    text: str | None = None
    messages: list | None = None
    max_new_tokens: int = 128
    temperature: float = 0.7
    top_p: float = 0.95


def normalize_prompt(payload: dict) -> str:
    # Support multiple payload shapes: prompt, input, text, messages
    if payload.get('prompt'):
        return payload['prompt']
    if payload.get('input'):
        return payload['input']
    if payload.get('text'):
        return payload['text']
    if payload.get('messages') and isinstance(payload.get('messages'), list):
        # join message contents (assume chat-like structure)
        parts = []
        for m in payload['messages']:
            if isinstance(m, dict) and 'content' in m:
                parts.append(m['content'])
            elif isinstance(m, str):
                parts.append(m)
        return "\n".join(parts)
    return ''


@app.get('/health')
async def health():
    return {"status": "ok"}


@app.post('/generate')
async def generate(req: Request):
    payload = await req.json()
    prompt = normalize_prompt(payload)
    max_new_tokens = int(payload.get('max_new_tokens', payload.get('max_tokens', 128)))
    temperature = float(payload.get('temperature', 0.7))

    # Lazy import and model load to speed up module import time
    from transformers import AutoTokenizer, AutoModelForCausalLM, pipeline

    model_name = payload.get('model') or 'google/gemma-3-270m'

    # Create a pipeline for text generation. device_map='auto' will use GPU if available.
    pipe = pipeline('text-generation', model=model_name)

    gen = pipe(prompt, max_new_tokens=max_new_tokens, do_sample=True, temperature=temperature)
    # Pipeline returns a list of dicts with 'generated_text'
    text = gen[0].get('generated_text') if gen and isinstance(gen, list) and 'generated_text' in gen[0] else str(gen)

    return {"generated_text": text}


if __name__ == '__main__':
    uvicorn.run(app, host='0.0.0.0', port=8000)
