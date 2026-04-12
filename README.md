# Vulcan OmniPro 220 — AI Assistant

> A multimodal reasoning agent for the Vulcan OmniPro 220 welder.
> Ask it anything — setup, settings, polarity, troubleshooting.
> It answers in text, interactive artifacts, inline manual diagrams, and voice.

**[Live Demo →](https://prox-challenge-production-ce69.up.railway.app)**

---

## Quick Start

```bash
git clone <your-fork>
cd <your-fork>
cp .env.example .env        # add your ANTHROPIC_API_KEY
./start.sh                  # installs deps and starts everything
```

Open **http://localhost:5173** — you're talking to the welder in under 2 minutes.

> First request loads the three PDF manuals into context. All subsequent requests
> in the same session use prompt caching and are faster.

### Manual setup

```bash
# Backend
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn main:app --port 8000 --reload

# Frontend (new terminal)
cd frontend
npm install
npm run dev
```

---

## What It Does

### 1. Deep technical accuracy

The full owner's manual (48 pages), quick-start guide, and selection chart are passed to
Claude on every request as native PDF document blocks. Claude sees text, tables, and images —
no chunking, no retrieval, nothing lost. Questions that require cross-referencing multiple
sections, reading a wiring schematic, or interpreting a duty-cycle matrix all work correctly.

### 2. Multimodal responses — three modes

**Interactive artifacts** — when a question is best answered visually, Claude generates a
self-contained HTML+JS artifact rendered in a sandboxed iframe:

- Duty cycle calculator (real matrix values from the manual)
- Polarity/cable connection diagrams (SVG, per process)
- Settings configurator — pick process + base metal + thickness, get voltage and wire speed
- Troubleshooting flowcharts — clickable decision trees for porosity, spatter, arc instability

**Inline manual images** — when a diagram from the actual manual would help, Claude calls
`show_manual_image`. The backend renders that PDF page with PyMuPDF at 144 dpi and streams
it as a base64 PNG. The image appears directly in the chat with a caption and page reference.

**Voice** — mic button for speech-to-text input (Web Speech API); "Voice On" toggle
for text-to-speech output. ElevenLabs (`ELEVENLABS_API_KEY`) gives natural human voices
with a six-voice picker. Falls back to browser SpeechSynthesis automatically.

### 3. Tone

Warm, direct, like a knowledgeable friend in the garage. Real numbers from the manual,
not vague guidance. Asks one clarifying question when the question is ambiguous.

---

## Architecture

```
User question
  → FastAPI /api/chat (SSE stream)
  → Claude Sonnet 4.6 with all 3 PDFs attached as document blocks (cached)
  → Streams text chunks → frontend renders live
  → If visual would help → Claude calls create_artifact(title, html_code)
        → frontend renders artifact in sandboxed <iframe>
  → If manual diagram would help → Claude calls show_manual_image(doc, page, caption)
        → backend renders PDF page via PyMuPDF → streams as base64 PNG
  → Tool results fed back → Claude continues streaming
  → stop_reason = end_turn → done
```

**Why no RAG / vector database:** The three manuals are 48 pages total. Claude's context
window holds them easily, with full image and table content intact. RAG would chunk the
PDFs, destroy image content, add retrieval latency, and introduce recall errors — none of
which help at this scale.

---

## Tech Stack

| Layer | Technology |
|---|---|
| AI model | Claude Sonnet 4.6 (`claude-sonnet-4-6`) |
| Backend | Python · FastAPI · uvicorn |
| Frontend | React 18 · Vite · TypeScript · Tailwind CSS |
| Streaming | Server-Sent Events (SSE) |
| PDF context | Anthropic native document API + prompt caching |
| PDF rendering | PyMuPDF (inline manual images) |
| TTS (enhanced) | ElevenLabs via backend proxy |
| TTS (default) | Browser SpeechSynthesis |
| STT | Browser Web Speech API |
| Artifact rendering | Sandboxed `<iframe srcDoc>` |
| Hosting | Docker · Railway |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Your Anthropic API key |
| `ELEVENLABS_API_KEY` | No | Enables natural voice output (falls back to browser TTS without it) |

---

## Deploying to Railway

1. Push your fork to GitHub
2. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub repo
3. Add environment variables: `ANTHROPIC_API_KEY` (and optionally `ELEVENLABS_API_KEY`)
4. Railway auto-detects the `Dockerfile` and builds — done

The Docker build compiles the React frontend and serves it from FastAPI. One service, one URL.

---

## Project Structure

```
├── backend/
│   ├── agent.py          # Claude agent: tools, PDF loading, streaming loop
│   ├── main.py           # FastAPI: /api/chat (SSE), /api/tts, /api/config, static serving
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.tsx                        # State, SSE parsing, voice mode loop
│       ├── types.ts                       # Message, Artifact, ManualImage interfaces
│       ├── components/
│       │   ├── ChatWindow.tsx             # Message list + welcome screen
│       │   ├── MessageBubble.tsx          # Markdown + manual image cards + artifact host
│       │   ├── ArtifactPanel.tsx          # Sandboxed iframe artifact renderer
│       │   ├── InputBar.tsx               # Textarea + mic button
│       │   └── VoiceModeOverlay.tsx       # Hands-free voice mode UI
│       └── hooks/
│           ├── useTheme.ts                # Dark/light context
│           ├── useSpeechRecognition.ts    # Web Speech API wrapper
│           └── useTextToSpeech.ts         # ElevenLabs + SpeechSynthesis
├── files/
│   ├── owner-manual.pdf
│   ├── quick-start-guide.pdf
│   └── selection-chart.pdf
├── Dockerfile
├── .env.example
└── start.sh
```

---

## Example Questions

- *"What's the duty cycle for MIG at 200A on 240V?"* → duty cycle calculator
- *"How do I set up polarity for TIG?"* → polarity diagram
- *"Show me the wire feed mechanism"* → inline manual image
- *"I'm getting porosity in my flux-cored welds"* → troubleshooting flowchart
- *"What settings for 1/4" mild steel with MIG?"* → settings configurator
- *"Walk me through setting up for Stick from scratch"* → step-by-step with diagrams
