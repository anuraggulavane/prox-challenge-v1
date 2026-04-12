import os
import json
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", ".env"))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
import httpx

from agent import load_pdfs, stream_agent_response

# ── Startup: load PDFs once ──────────────────────────────────────────────────

pdfs: dict[str, str] = {}
fitz_docs: dict[str, object] = {}

@asynccontextmanager
async def lifespan(app: FastAPI):
    global pdfs, fitz_docs
    print("Loading PDF manuals...")
    pdfs, fitz_docs = load_pdfs()
    print(f"Ready. {len(pdfs)} manuals loaded.")
    yield

app = FastAPI(title="Vulcan OmniPro 220 Assistant", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Models ───────────────────────────────────────────────────────────────────

class ChatRequest(BaseModel):
    messages: list[dict]
    api_history: list[dict] = []

class TTSRequest(BaseModel):
    text: str
    voice_id: str = "EXAVITQu4vr4xnSDxMaL"  # default: Sarah

# ── Routes ───────────────────────────────────────────────────────────────────

@app.get("/api/config")
async def get_config():
    """Tells the frontend which optional features are available."""
    return {
        "elevenlabs_available": bool(os.getenv("ELEVENLABS_API_KEY")),
    }


@app.post("/api/chat")
async def chat(request: ChatRequest):
    """
    Streams the agent response as Server-Sent Events.

    Each event is a JSON object:
      data: {"type": "text",     "content": "..."}
      data: {"type": "artifact", "title": "...", "code": "..."}
      data: {"type": "error",    "message": "..."}
      data: [DONE]
    """
    async def generate():
        async for event in stream_agent_response(request.messages, pdfs, fitz_docs, request.api_history or None):
            yield f"data: {json.dumps(event)}\n\n"
        yield "data: [DONE]\n\n"

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "Connection": "keep-alive",
        },
    )


@app.post("/api/tts")
async def text_to_speech(request: TTSRequest):
    """
    Converts text to speech via ElevenLabs.
    Returns 404 if ELEVENLABS_API_KEY is not configured — the frontend falls
    back to the browser's built-in SpeechSynthesis API in that case.
    """
    api_key = os.getenv("ELEVENLABS_API_KEY")
    if not api_key:
        raise HTTPException(status_code=404, detail="ElevenLabs not configured")

    text = request.text[:1500]

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{request.voice_id}",
            headers={"xi-api-key": api_key, "Content-Type": "application/json"},
            json={
                "text": text,
                # eleven_turbo_v2_5: ElevenLabs' latest model — much more natural than v1
                "model_id": "eleven_turbo_v2_5",
                "voice_settings": {
                    "stability": 0.35,
                    "similarity_boost": 0.85,
                    "style": 0.25,
                    "use_speaker_boost": True,
                },
            },
        )

    if response.status_code != 200:
        raise HTTPException(status_code=502, detail=f"ElevenLabs TTS failed: {response.text}")

    return Response(content=response.content, media_type="audio/mpeg")


# ── Serve built frontend in production ───────────────────────────────────────
# In dev, Vite's dev server handles the frontend (with proxy to this backend).
# In production (Docker / Railway), FastAPI serves the pre-built React app.
_frontend_dist = Path(__file__).parent.parent / "frontend" / "dist"
if _frontend_dist.exists():
    app.mount("/", StaticFiles(directory=str(_frontend_dist), html=True), name="static")
