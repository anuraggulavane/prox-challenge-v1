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

> `start.sh` sets up the Python virtualenv, installs Node deps, and runs both
> backend and frontend in one terminal. First request loads the three PDF manuals
> into context — all subsequent requests in the same session hit the prompt cache
> and are significantly faster.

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

### 2. Multimodal responses — three output modes

**Interactive artifacts** — when a question is best answered visually, Claude generates a
self-contained HTML+JS artifact rendered in a sandboxed iframe:

- Duty cycle calculator (real matrix values from the manual)
- Polarity/cable connection diagrams (SVG with color-coded cables, labeled sockets)
- Settings configurator — pick process + material + thickness, get exact voltage and wire speed
- Troubleshooting flowcharts — clickable decision trees for porosity, spatter, arc instability
- Process comparison — side-by-side visual breakdown of MIG, TIG, Flux-Cored, Stick

**Inline manual images** — when a diagram from the actual manual would help, Claude calls
`show_manual_image`. The backend renders that PDF page with PyMuPDF at 144 dpi and streams
it as a base64 PNG. The image appears directly in the chat with a caption and page reference.
Claude can and does call this multiple times per response when several pages are relevant — for
example, surfacing both the connection diagram and the settings chart for a TIG setup question.

**Voice** — mic button for speech-to-text input (Web Speech API); "Voice On" toggle for
text-to-speech output; and a full hands-free Voice Mode with animated overlay that
auto-listens, submits, and speaks in a continuous loop. ElevenLabs (`ELEVENLABS_API_KEY`)
gives natural human voices with a six-voice picker. Falls back to browser SpeechSynthesis
automatically if no ElevenLabs key is provided.

### 3. Helpfulness and tone

Warm, direct, like a knowledgeable friend in the garage. Real numbers from the manual, not
vague guidance. Asks one clarifying question when a question is ambiguous before diagnosing.
Knows when to say "the manual doesn't specify this" rather than inventing specs.

### 4. Multi-turn conversation continuity

Most agents lose context about what they've already shown between turns. This one doesn't.
After each response, the frontend stores the raw API messages from that turn — including all
`tool_use` and `tool_result` blocks — and replays them verbatim on subsequent requests. Claude
can reference, update, or extend an artifact it created two turns ago, and builds on its
troubleshooting history rather than starting fresh on every follow-up.

---

## Knowledge Extraction

The manuals present information in four formats: prose, tables, labeled diagrams, and
decision matrices. Each requires a different extraction approach.

**Prose and tables** — Claude natively reads these as text within the PDF document blocks.
Specs like "maximum output 220A / 28V at 40% duty cycle on 240V" are read directly and cited
with page numbers in responses.

**Labeled diagrams and schematics** — Claude reads them visually within the PDF. When the
diagram itself is what the user needs to see (cable routing, front panel layout, wire drive
assembly), the agent calls `show_manual_image` and PyMuPDF renders the exact page as a
high-resolution PNG streamed inline. The user sees the original schematic, not a Claude
interpretation of it.

**Decision matrices and charts** — the selection chart and duty cycle matrix are read by
Claude and reproduced as interactive artifacts when a user asks a question that would require
reading across multiple rows and columns. The user can filter, explore, and interact with the
real data rather than reading a table passively.

**Visual-only content** — some critical information (weld diagnosis photos, process selection
diagrams) exists only as images. Because the full PDF is passed as a document block rather
than extracted text, Claude has access to this visual content natively and can reference and
surface it. This is the main reason RAG was not used — it would have destroyed image content.

---

## Architecture

```
User question
  → FastAPI /api/chat (SSE stream)
  → Claude Sonnet 4.6 with all 3 PDFs as document blocks (prompt cached)
  → Streams text chunks → frontend renders live

  → If visual would help:
        Claude calls create_artifact(title, html_code)
        → frontend renders in sandboxed <iframe>

  → If manual diagram would help:
        Claude calls show_manual_image(doc, page, caption)
        → PyMuPDF renders PDF page → streams as base64 PNG

  → Tool results fed back → Claude continues (agentic loop, up to 10 iterations)
  → stop_reason = end_turn → done

  → turn_end event emitted with raw API messages (tool_use + tool_result blocks)
  → frontend stores as api_history → replayed verbatim on next turn
```

**Rate limit handling:** Requests that hit the 429 rate limit are retried automatically with
exponential backoff (5s → 10s → 20s) before surfacing an error to the user.

---

## Design Decisions

**Full PDF context over RAG**

The three manuals are 48 pages total — well within Claude's context window. Passing them as
native document blocks means Claude sees everything: text, tables, and images. RAG would
chunk the PDFs (destroying image content), add retrieval latency, and introduce recall errors
when answers span multiple sections. At this scale, full context is strictly better.

**Prompt caching on PDF blocks**

Each PDF block is tagged with `cache_control: ephemeral`. Anthropic caches these for 5
minutes, so the full PDF load cost is only paid once per cache window. Repeated questions in
a session are cheap cache reads, not full re-sends.

**SSE over WebSockets**

The communication pattern is strictly one-way server push during a response — SSE is the
right primitive. No WebSocket handshake overhead, no bidirectional state to manage, works
through standard HTTP proxies and Railway's infrastructure without any special configuration.

**Single Docker service**

FastAPI serves the pre-built React frontend directly from its static file mount. One URL, no
CORS, no reverse proxy config, no separate frontend service on Railway. Simpler deploy, fewer
failure points.

**React state for theming over Tailwind dark: variants**

Tailwind's `dark:` variants require the `dark` class on the root element but the behavior was
inconsistent across component boundaries in this setup. ThemeContext provides a single `isDark`
boolean from React state; every component derives its classes synchronously. Explicit but
reliable.

**Verbatim API history for multi-turn continuity**

Storing only the text content of previous messages (the naive approach) means Claude loses
knowledge of every artifact it created and every image it showed. Storing the raw API message
format — including `tool_use` and `tool_result` blocks — and replaying it verbatim means
Claude has full memory of every action it took, enabling it to update previous artifacts,
continue troubleshooting threads, and avoid repeating suggestions.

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
│   ├── agent.py          # Claude agent: tools, PDF loading, agentic loop, turn history
│   ├── main.py           # FastAPI: /api/chat (SSE), /api/tts, /api/config, static serving
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.tsx                        # State, SSE parsing, api_history, voice mode
│       ├── types.ts                       # Message, Artifact, ManualImage interfaces
│       ├── components/
│       │   ├── ChatWindow.tsx             # Message list + welcome screen
│       │   ├── MessageBubble.tsx          # Markdown + manual images + artifact panels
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

- *"Build me an interactive settings calculator for MIG welding"* → configurator artifact
- *"Draw me the cable connection diagram for TIG — show polarity, torch, work clamp, gas"* → SVG diagram
- *"Show me the control panel layout AND the wire drive assembly diagram"* → two manual pages inline
- *"What's the duty cycle at 200A on 240V? Show the full matrix"* → duty cycle calculator
- *"I'm getting porosity in my flux-cored welds — walk me through diagnosis"* → troubleshooting flowchart
- *"Compare all four welding processes side by side"* → process comparison artifact
- *"Walk me through setting up for Stick from scratch"* → step-by-step with diagrams
