# Changes Log

A running record of every change made to this project, from blank repo to current state.

---

## Phase 1 — Initial Project Build

Started from an empty repo with only the three PDF manuals and original challenge README.

### Backend (`backend/`)

**`agent.py`** — Created from scratch
- Loads all three PDF manuals (`owner-manual.pdf`, `quick-start-guide.pdf`, `selection-chart.pdf`) as base64-encoded documents at startup
- Attaches PDFs to every API request using Anthropic's native document API — Claude sees full text AND images in every turn, no RAG/vector database needed
- Applies `cache_control: ephemeral` prompt caching on PDF blocks to reduce API costs on repeat turns
- Defines the `create_artifact` tool — when Claude wants to show something visual/interactive, it generates self-contained HTML+JS code
- Implements an agentic tool-use loop: streams text → detects tool calls → executes tools → feeds results back → continues streaming
- System prompt sets persona ("knowledgeable friend in the garage"), response style, and detailed artifact code standards (dark theme, real manual values, no CDN deps)

**`main.py`** — Created from scratch
- FastAPI server with three routes:
  - `POST /api/chat` — streams agent response as Server-Sent Events (SSE)
  - `POST /api/tts` — proxies text-to-speech requests to ElevenLabs
  - `GET /api/config` — tells frontend which optional features (ElevenLabs) are available
- Loads PDFs once at startup via `lifespan` context manager
- CORS configured for `localhost:5173` and `localhost:3000`

**`requirements.txt`** — Created
- `anthropic`, `fastapi`, `uvicorn[standard]`, `python-dotenv`, `httpx`

### Frontend (`frontend/`)

**Config files** — Created from scratch
- `package.json` — React 18, Vite, TypeScript, Tailwind CSS, react-markdown, remark-gfm
- `vite.config.ts` — Vite proxy: `/api/*` → `http://localhost:8000` (no CORS issues in dev)
- `tailwind.config.js`, `postcss.config.js`, `tsconfig.json`, `index.html`

**`src/types.ts`** — Created
- `Message` interface: `id`, `role`, `content`, `artifact?`, `isStreaming?`
- `Artifact` interface: `title`, `code`

**`src/index.css`** — Created
- Tailwind directives, custom scrollbar, prose/markdown styles, streaming cursor blink animation, mic pulse animation

**`src/main.tsx`** — Created
- React root entry point

**`src/App.tsx`** — Created
- Root component managing all state: messages, loading, voice, streaming
- SSE stream parser: handles `text`, `artifact`, `error`, and `[DONE]` events
- Sends conversation history + user message to `/api/chat` on submit

**`src/components/ChatWindow.tsx`** — Created
- Scrollable message list with auto-scroll to bottom
- Welcome screen with 4 clickable suggested questions (dispatched via custom DOM event)

**`src/components/MessageBubble.tsx`** — Created
- Renders user messages (right-aligned orange bubble) and assistant messages (left-aligned with avatar)
- Uses `react-markdown` + `remark-gfm` for full markdown rendering (tables, bold, code blocks)
- Shows animated thinking dots while streaming, blinking cursor during text stream
- Voice "Read aloud" button on completed assistant messages

**`src/components/ArtifactPanel.tsx`** — Created
- Renders Claude-generated HTML artifacts in a sandboxed `<iframe srcDoc>` (`sandbox="allow-scripts"`)
- Header shows artifact title + "interactive" badge
- Collapse/expand toggle

**`src/components/InputBar.tsx`** — Created
- Auto-resizing textarea (up to 160px)
- Mic button (hidden unless voice is enabled)
- Send button with loading spinner
- Enter to send, Shift+Enter for new line
- Listens for `suggestion` custom DOM events from the welcome screen chips

**`src/hooks/useSpeechRecognition.ts`** — Created
- Wraps browser `SpeechRecognition` / `webkitSpeechRecognition`
- Continuous mode with interim results — live transcript appears in the input field as you speak
- Auto-detects browser support

**`src/hooks/useTextToSpeech.ts`** — Created
- Tries ElevenLabs `/api/tts` first (if available)
- Falls back to browser `SpeechSynthesis` automatically
- Strips markdown before reading aloud (no "asterisk asterisk bold asterisk asterisk")

### Root Files

**`.env.example`** — Updated (was just `ANTHROPIC_API_KEY`)
- Added `ELEVENLABS_API_KEY` with explanation

**`start.sh`** — Created
- Single script to start both backend and frontend
- Checks for `.env` and non-empty `ANTHROPIC_API_KEY`
- Auto-installs Python venv and Node modules if missing
- Starts uvicorn in background, Vite in foreground; kills both on Ctrl+C

**`README.md`** — Replaced original challenge README with project documentation
- Quick start (2 commands)
- Architecture explanation (why no RAG, how artifacts work, how voice works)
- Tech stack table
- Environment variables
- Project structure
- Example questions to try

---

## Phase 2 — Prox Branding

### Logo

- Fetched official Prox SVG logo from `useprox.com/prox.svg`
- Modified SVG paths from `fill="black"` to `fill="currentColor"` so the logo adapts to CSS color
- Saved to `frontend/public/prox.svg`
- Replaced the custom flame SVG avatar in the header with the official Prox wordmark

### Welcome Screen

- Replaced the orange circle + flame icon in the welcome screen center with the full Prox wordmark (`prox.svg` at `h-9`)
- Logo inverts automatically based on theme (dark mode → white logo, light mode → black logo)

---

## Phase 3 — Dark / Light Mode

### `tailwind.config.js`
- Added `darkMode: 'class'`

### `src/hooks/useTheme.ts` — Created
- `ThemeContext` (React context providing `isDark: boolean`)
- `useTheme()` hook consumed by all components

### Theme Logic (`App.tsx`)
- On mount: reads `localStorage('theme')` first; falls back to `window.matchMedia('prefers-color-scheme: dark')`
- Watches OS preference changes — auto-follows unless user has manually overridden
- Toggle saves preference to `localStorage`
- `ThemeContext.Provider` wraps the entire component tree

### Why Tailwind `dark:` variants were abandoned
- Initial implementation used `document.documentElement.classList` + Tailwind `dark:` CSS variants — this caused the toggle to only update the logo (React state) but not background/text colors (CSS didn't re-evaluate reliably)
- Fix: moved all color logic into React state via `useTheme()` context. Every component reads `isDark` and computes class strings conditionally (e.g. `isDark ? 'bg-slate-900' : 'bg-gray-50'`). No Tailwind `dark:` variants used anywhere.

### Components updated for light/dark
- `App.tsx` — page bg, header bg, borders, buttons
- `ChatWindow.tsx` — welcome screen text, suggestion chips
- `MessageBubble.tsx` — thinking dots, prose text, voice button
- `ArtifactPanel.tsx` — border, header bg, badge
- `InputBar.tsx` — wrapper bg/border, textarea text/placeholder, mic button hover

### `index.css` updates
- Light mode prose styles as default
- `.dark .prose-chat *` overrides for dark mode markdown
- `.dark .chat-scroll::-webkit-scrollbar-thumb` for dark scrollbar
- `html { transition: background-color 0.2s }` for smooth theme switch

### Sun/moon toggle button
- Added to header top-right
- Shows sun icon in dark mode, moon icon in light mode

---

## Phase 4 — UI Polish

### Header
- Subtitle changed from `"Vulcan OmniPro 220 Assistant"` to `"Vulcan Assistant"`
- Added thin vertical divider between logo and subtitle

### User message bubble
- Changed from `bg-orange-500 text-white` (bright orange) to neutral gray
  - Light mode: `bg-gray-100 text-gray-800`
  - Dark mode: `bg-slate-700 text-slate-100`
- Matches Claude's own chat style

### Input bar
- Focus border changed from orange (`border-orange-300`) to neutral gray
- Listening state uses red border (mic active indicator)

### Assistant avatar
- Replaced orange circle + Prox geometric symbol SVG with the actual Prox wordmark (`prox.svg`)
- Small neutral pill: `bg-gray-100` (light) / `bg-slate-700` (dark) with `h-3` logo inside
- Consistent with header and welcome screen branding

---

## Phase 5 — Voice Improvements

### ElevenLabs model upgrade (`backend/main.py`)
- Model changed from `eleven_monolingual_v1` (robotic) → `eleven_turbo_v2_5` (ElevenLabs' latest, noticeably more natural)
- Voice settings tuned for expressiveness:
  - `stability: 0.35` (was 0.5) — more natural variation
  - `similarity_boost: 0.85` (was 0.75) — stronger voice character
  - Added `style: 0.25` — expressiveness
  - Added `use_speaker_boost: true` — clarity

### Voice picker (`App.tsx` + `main.py` + `useTextToSpeech.ts`)
- `TTSRequest` model now accepts optional `voice_id` field (default: Sarah)
- `useTextToSpeech` hook accepts `voiceId` parameter and forwards to API
- 6 built-in ElevenLabs voices selectable from a dropdown in the header:
  - Sarah (warm female), Laura (clear female), Aria (professional female)
  - Charlie (casual male), George (warm male), Roger (authoritative male)
- Voice picker only appears when Voice is On AND ElevenLabs is configured
- Default voice changed from Rachel to Sarah (more natural)

---

## Phase 6 — Inline Manual Image Surfacing

### `backend/requirements.txt`
- Added `PyMuPDF>=1.24.0` (fitz) for PDF page rendering

### `backend/agent.py`
- Added `import fitz` with graceful fallback if PyMuPDF is not installed
- Added `show_manual_image` tool definition to `TOOLS` list:
  - Inputs: `document` (enum of the 3 PDFs), `page` (1-based integer), `caption` (string)
  - Triggers: diagrams, figures, tables, control panel layouts, part callouts
- Updated `load_pdfs()` — now returns `(pdfs: dict[str, str], fitz_docs: dict[str, object])` tuple instead of just pdfs; opens each PDF with `fitz.open()` alongside the base64 encoding
- Added `render_page_as_png(fitz_docs, document, page)` — renders a PDF page at 2× zoom (≈144 dpi) to a base64-encoded PNG; returns `None` on any error
- Updated `stream_agent_response(conversation, pdfs, fitz_docs)` — added `fitz_docs` parameter; handles `show_manual_image` tool calls by calling `render_page_as_png` and yielding `{"type": "manual_image", "document", "page", "caption", "image"}` events
- Updated system prompt to include `show_manual_image` usage guidelines

### `backend/main.py`
- Updated lifespan to unpack new `(pdfs, fitz_docs)` tuple from `load_pdfs()`
- Passes `fitz_docs` to `stream_agent_response()`

### `frontend/src/types.ts`
- Added `ManualImage { document, page, caption, image }` interface
- Added `images?: ManualImage[]` field to `Message` interface

### `frontend/src/App.tsx`
- SSE parser now handles `manual_image` events — appends to the streaming message's `images` array

### `frontend/src/components/MessageBubble.tsx`
- Added `ManualImageCard` component: renders the base64 PNG in a rounded card with caption and `Doc · p.N` metadata line; themed for dark/light
- Assistant message now renders `message.images` as a stacked list of `ManualImageCard`s below the text, above the artifact

---

## Phase 7 — Hands-Free Voice Mode

### `frontend/src/hooks/useSpeechRecognition.ts`
- Added `startListeningOnce(onDone: (text: string) => void)` method
  - Uses `continuous: false` so the browser auto-stops after detecting end of speech
  - Shows live interim transcript while speaking
  - Calls `onDone` with the final transcript when recognition ends
  - Clears transcript state after firing callback

### `frontend/src/components/VoiceModeOverlay.tsx` — Created
- Full-screen overlay with animated orb and state label
  - **Listening**: orange pulsing rings + mic icon
  - **Thinking**: grey bounce dots
  - **Speaking**: blue pulsing rings + speaker icon
- Shows live transcript (what the user just said) while listening
- "End Voice Mode" button to exit cleanly

### `frontend/src/App.tsx`
- Added `voiceMode` state + `voiceModeRef` (ref keeps value accessible inside async callbacks)
- `useSpeechRecognition` hook now destructured here alongside `useTextToSpeech`
- Auto-listen loop via `useEffect`: when `voiceMode && !isLoading && !isSpeaking && !isListening` → calls `startListeningOnce`; on callback, sends the message (if still in voice mode)
- `exitVoiceMode()` stops TTS, clears state, exits mode
- **Voice Mode button** in header — activates voice mode and enables voice (TTS) simultaneously; only shown when browser STT is supported
- `VoiceModeOverlay` rendered (absolutely positioned over full app) when `voiceMode` is true
