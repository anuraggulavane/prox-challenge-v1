# Vulcan OmniPro 220 — AI Assistant

A multimodal reasoning agent for the Vulcan OmniPro 220 welder. Ask it anything — setup, settings, troubleshooting. It answers in text, voice, and live interactive artifacts (calculators, diagrams, flowcharts).

---

## Quick Start

```bash
git clone <your-fork>
cd <your-fork>
cp .env.example .env        # add your ANTHROPIC_API_KEY
./start.sh                  # installs deps + starts everything
```

Open **http://localhost:5173** and start asking questions.

> The first request is slightly slower because the three PDF manuals are loaded into context. Subsequent requests in the same session use prompt caching.

### Manual setup (if you prefer)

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

## Architecture

### How the agent works

The agent is built on the Anthropic Claude SDK. Three PDF manuals (owner manual, quick-start guide, selection chart) are base64-encoded at startup and prepended to every API request as document blocks. Claude sees the full manuals — text, tables, and images — on every turn.

**Prompt caching** (`cache_control: ephemeral`) is applied to all PDF document blocks. The first request bakes the PDFs into the cache; subsequent requests within the 5-minute window only bill for the new tokens, not the ~50MB of manual content.

The agent runs an **agentic tool-use loop**:

```
User question
  → Claude streams text explanation
  → If visual/interactive content would help, Claude calls create_artifact(title, code)
  → Frontend renders the artifact HTML in a sandboxed iframe
  → Claude receives a "artifact rendered" tool result and continues (optional follow-up text)
  → Loop repeats until stop_reason = "end_turn"
```

### Why no RAG / vector database

The manuals are 48 pages total. Claude's context window easily holds all three documents including their images and tables. A RAG pipeline would require chunking the PDFs, losing image content entirely, and adding retrieval latency with no quality benefit at this scale. Full-document context is the right call here.

### Multimodal responses via artifacts

When a question is best answered visually, Claude generates a self-contained HTML+JS document. The frontend renders it in a sandboxed `<iframe>` using the `srcDoc` attribute.

Examples of what gets generated:
- **Duty cycle calculator** — dropdowns for process/voltage/amperage, outputs on/off time percentages with real values from the manual's duty cycle matrix
- **Polarity diagrams** — SVG showing which terminal each cable connects to for each process (MIG vs TIG vs Stick)
- **Settings configurator** — pick process + base metal + thickness, get recommended voltage and wire speed
- **Troubleshooting flowcharts** — interactive click-through decision trees for common problems (porosity, spatter, arc instability)

The artifact system is inspired by Claude's artifact rendering in claude.ai: Claude generates structured code on a tool call, the frontend intercepts it, renders it live.

### Voice

Voice is a wrapper around the text pipeline — Claude only speaks "text language."

- **Speech → Text**: Browser Web Speech API (`SpeechRecognition`). Click the mic, speak, click again to send. Live transcript appears in the input field.
- **Text → Speech**: Two tiers:
  - **ElevenLabs** (if `ELEVENLABS_API_KEY` is in `.env`) — natural human voice, routed through the backend `/api/tts` endpoint
  - **Browser SpeechSynthesis** (fallback, always available) — robotic but functional

Markdown is stripped before TTS so you hear clean prose, not asterisks and headers.

---

## Tech Stack

| Layer | Technology |
|---|---|
| AI model | Claude Sonnet 4.6 (`claude-sonnet-4-6`) |
| Backend | Python · FastAPI · `uvicorn` |
| Frontend | React 18 · Vite · TypeScript · Tailwind CSS |
| Streaming | Server-Sent Events (SSE) |
| PDF handling | Anthropic native document API with prompt caching |
| TTS (enhanced) | ElevenLabs via backend proxy |
| TTS (default) | Browser `SpeechSynthesis` |
| STT | Browser `SpeechRecognition` (Web Speech API) |
| Artifact rendering | Sandboxed `<iframe srcDoc>` |

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `ANTHROPIC_API_KEY` | Yes | Your Anthropic API key |
| `ELEVENLABS_API_KEY` | No | Enables natural voice output. Without it, the app falls back to browser TTS. |

---

## Project Structure

```
├── backend/
│   ├── agent.py        # Claude agent: system prompt, tool definitions, streaming loop
│   ├── main.py         # FastAPI server: /api/chat (SSE), /api/tts, /api/config
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.tsx                          # Root: state, streaming, SSE parsing
│       ├── components/
│       │   ├── ChatWindow.tsx               # Message list + welcome screen
│       │   ├── MessageBubble.tsx            # Markdown rendering + artifact host
│       │   ├── ArtifactPanel.tsx            # iframe artifact renderer
│       │   └── InputBar.tsx                 # Text input + mic button
│       └── hooks/
│           ├── useSpeechRecognition.ts      # Web Speech API wrapper
│           └── useTextToSpeech.ts           # ElevenLabs + SpeechSynthesis wrapper
├── files/
│   ├── owner-manual.pdf
│   ├── quick-start-guide.pdf
│   └── selection-chart.pdf
├── .env.example
└── start.sh
```

---

## Example Questions to Try

- *"What's the duty cycle for MIG welding at 200A on 240V?"* → duty cycle calculator
- *"How do I set up polarity for TIG welding?"* → polarity diagram
- *"I'm getting porosity in my flux-cored welds. Help."* → troubleshooting flowchart
- *"What wire speed and voltage should I use for 1/4" mild steel with MIG?"* → settings configurator
- *"Walk me through setting up for Stick welding from scratch"* → step-by-step with diagrams
