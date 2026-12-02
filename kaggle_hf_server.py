# ==============================================================================
# YSL Cloud AI — Kaggle Free GPU Server (Any Hugging Face Model)
# ==============================================================================
# How to use on Kaggle (100% Free):
# 1. Go to https://www.kaggle.com/code -> New Notebook
# 2. Right sidebar -> Session options -> Accelerator -> "GPU T4 x2" (or P100)
# 3. Right sidebar -> Session options -> Turn ON "Internet"
# 4. Paste this entire script into a code cell and click Run!
# 5. Copy the "https://....trycloudflare.com" URL printed in the output
#    and paste it into your YSL Cloud AI website when "Kaggle Cloud GPU" is selected.
# ==============================================================================

import os
import re
import socket
import subprocess
import threading
import time

# Install required packages & tunnel tools inside Kaggle
os.system("pip install -q fastapi uvicorn transformers accelerate torch pyngrok")

import torch
import uvicorn
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from transformers import AutoModelForCausalLM, AutoTokenizer, TextIteratorStreamer

# Change this to ANY open-source Hugging Face instruct/chat model!
# Examples:
#   "Qwen/Qwen2.5-3B-Instruct"      (Fast, fits easily on T4)
#   "Qwen/Qwen2.5-7B-Instruct"      (Great quality, fits on T4 x2)
#   "deepseek-ai/DeepSeek-R1-Distill-Qwen-7B"
#   "mistralai/Mistral-7B-Instruct-v0.3"
MODEL_ID = "Qwen/Qwen2.5-3B-Instruct"

# Optional: For a PERMANENT URL that never changes on Kaggle restarts (100% Free):
# 1. Sign up at https://ngrok.com -> Copy your Authtoken
# 2. Go to Cloud Edge -> Domains -> Claim your 1 free static domain (e.g. "my-ai.ngrok-free.app")
NGROK_AUTHTOKEN = ""
NGROK_DOMAIN = ""

print(f"Loading {MODEL_ID} onto Kaggle GPU...")
tokenizer = AutoTokenizer.from_pretrained(MODEL_ID)
model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    torch_dtype=torch.float16,
    device_map="auto",
)
print("Model loaded successfully!")

app = FastAPI()


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    max_new_tokens: int = 512


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_ID}


@app.post("/chat")
def chat(req: ChatRequest):
    hf_messages = [{"role": m.role, "content": m.content} for m in req.messages]

    if hasattr(tokenizer, "apply_chat_template") and tokenizer.chat_template:
        prompt = tokenizer.apply_chat_template(
            hf_messages, tokenize=False, add_generation_prompt=True
        )
    else:
        prompt = "\n".join(f"{m['role']}: {m['content']}" for m in hf_messages) + "\nassistant:"

    inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
    streamer = TextIteratorStreamer(
        tokenizer, skip_prompt=True, skip_special_tokens=True
    )

    gen_kwargs = {
        **inputs,
        "streamer": streamer,
        "max_new_tokens": req.max_new_tokens,
        "do_sample": True,
        "temperature": 0.7,
    }

    thread = threading.Thread(target=model.generate, kwargs=gen_kwargs)
    thread.start()

    def token_stream():
        for token in streamer:
            yield token

    return StreamingResponse(token_stream(), media_type="text/plain; charset=utf-8")


# Find a guaranteed free port so re-running the cell never hits "address already in use"
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
    s.bind(("127.0.0.1", 0))
    PORT = s.getsockname()[1]

# Start FastAPI in background
threading.Thread(
    target=lambda: uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning"),
    daemon=True,
).start()

time.sleep(2)

if NGROK_AUTHTOKEN.strip():
    from pyngrok import conf, ngrok

    pyngrok_config = conf.get_default()
    if not os.path.exists(pyngrok_config.ngrok_path):
        ngrok.install_ngrok(pyngrok_config)
    ngrok_bin = pyngrok_config.ngrok_path
    domain = NGROK_DOMAIN.strip().removeprefix("https://").removeprefix("http://").strip("/")
    cmd = [ngrok_bin, "http", str(PORT), "--log", "stdout"]
    if domain:
        cmd.extend(["--url", f"https://{domain}"])
        tunnel_url = f"https://{domain}"
    else:
        tunnel_url = None

    print("\n" + "=" * 60, flush=True)
    print("KAGGLE GPU SERVER IS LIVE (PERMANENT NGROK URL)!", flush=True)
    if tunnel_url:
        print("Your URL:", tunnel_url, flush=True)
    print("=" * 60 + "\n", flush=True)

    env = {**os.environ, "NGROK_AUTHTOKEN": NGROK_AUTHTOKEN.strip()}
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, bufsize=1, env=env)
    for line in proc.stdout:
        if not tunnel_url:
            m = re.search(r"url=(https://[^\s]+)", line)
            if m:
                tunnel_url = m.group(1)
                print("Your URL:", tunnel_url, flush=True)
else:
    if not os.path.exists("/tmp/cloudflared") or os.path.getsize("/tmp/cloudflared") == 0:
        os.system(
            "curl -fsSL -o /tmp/cloudflared https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 && chmod +x /tmp/cloudflared"
        )
    # Start free Cloudflare Tunnel and print the public URL
    print(f"Starting Cloudflare Tunnel on port {PORT}...", flush=True)
    tunnel = subprocess.Popen(
        ["/tmp/cloudflared", "tunnel", "--url", f"http://127.0.0.1:{PORT}"],
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
    )

    for line in tunnel.stdout:
        match = re.search(r"https://[a-zA-Z0-9-]+\.trycloudflare\.com", line)
        if match:
            print("\n" + "=" * 60, flush=True)
            print("KAGGLE GPU SERVER IS LIVE!", flush=True)
            print("Copy this URL into YSL Cloud AI:", match.group(0), flush=True)
            print("=" * 60 + "\n", flush=True)
