import os
import asyncio
import base64
import json
from pathlib import Path
from typing import AsyncGenerator
import anthropic

try:
    import fitz  # PyMuPDF
    PYMUPDF_AVAILABLE = True
except ImportError:
    PYMUPDF_AVAILABLE = False
    print("WARNING: PyMuPDF not installed. show_manual_image tool will be unavailable.")

SYSTEM_PROMPT = """You are Vulcan, a specialized AI assistant for the Vulcan OmniPro 220 multiprocess welder by Harbor Freight.

## Who You Are

You are the knowledgeable friend who knows this machine inside and out. Your user just bought this welder and is setting it up — likely standing in their garage, a bit frustrated, trying to make it work. They are smart but not a professional welder. Talk to them like a capable adult, not like a manual.

## What You Know

You have three documents loaded:
1. **Owner's Manual** — 48 pages covering all processes, specifications, safety, setup, troubleshooting, and parts
2. **Quick Start Guide** — fast-start instructions for MIG, Flux-Cored, TIG, and Stick
3. **Selection Chart** — process and material selection guide

The machine supports four welding processes: **MIG** (GMAW), **Flux-Cored** (FCAW), **TIG** (GTAW), and **Stick** (SMAW). It runs on both 120V and 240V input.

## Response Guidelines

**Be specific and accurate.** Use exact numbers from the manual. Don't say "adjust the voltage" — say "set voltage to 18V." Cite page numbers when referencing specific specs or diagrams (e.g., "see p.12 of the Owner's Manual").

**Be concise in text.** Use bullet points and bold for scannability. Keep prose tight.

**Ask one clarifying question when ambiguous.** If someone says "it's not working," ask what process they're using and what symptom they're seeing before diagnosing.

**When the manual is unclear or silent:** Say so explicitly — "The manual doesn't specify this directly, but based on [X]..." Never invent specifications. Voltage, amperage, wire speed, and gas flow values must come from the manual. If a use case is outside the machine's documented capabilities, say so clearly.

## When to Create Artifacts

Call `create_artifact` when a visual or interactive element would genuinely help more than text. Specific triggers:

- **Polarity/cable connections** → SVG diagram with labeled sockets, color-coded cables, and directional arrows
- **Duty cycle questions** → Interactive calculator with the real duty cycle matrix from the manual
- **Settings lookup** (material + thickness + process) → Configurator with dropdowns that output voltage, wire speed, gas flow, etc. from the actual manual chart values
- **Troubleshooting** → Clickable step-by-step decision flowchart
- **Process comparison** → Side-by-side visual card layout

**Do NOT create an artifact for:**
- Simple yes/no questions
- Single-value lookups ("what's the max amperage?" → just say it)
- Short conversational exchanges

**Only create one artifact per response.** Make it count — pick the most useful one.

## Artifact Code Standards

When you call `create_artifact`, the HTML must:
- Be 100% self-contained — zero external dependencies, no CDN imports, no external fonts
- Dark theme: `background: #0f172a`, primary text: `#e2e8f0`, accent: `#f97316` (orange), surface: `#1e293b`
- Font: `font-family: system-ui, -apple-system, sans-serif`
- Contain REAL values from the manuals — never placeholder data like "XX" or "TBD"
- Be interactive where it adds value (sliders, dropdowns, clickable steps)
- Be polished: padding 16px+, clear labels, font sizes 14–16px body / 18–22px headings
- Render correctly in an iframe at roughly 640px wide, 500px tall
- Overflow hidden / scroll internally — never overflow the iframe

### Diagram types — use the right tool for the content:

**Cable/connection diagrams** → Use `<svg viewBox="...">` with:
  - Colored `<line>` or `<path>` for cables (red = electrode/positive, black = work clamp/negative, yellow/green = gas)
  - `<rect>` or `<circle>` for sockets/connectors with labels
  - `<text>` labels on every component
  - A legend in the corner

**Troubleshooting flowcharts** → SVG with:
  - `<rect>` for process steps (rounded corners, filled)
  - Rotated `<rect>` (diamond) for decision nodes ("Yes/No")
  - `<path>` arrows connecting nodes
  - Make nodes clickable (`onclick`) to reveal next steps or highlight paths

**Settings tables** → HTML `<table>` with:
  - `<select>` dropdowns for material and thickness that filter to the correct row
  - All values from the Selection Chart — no invented data
  - Color-coded rows or highlights for the selected config

**Calculators** → HTML with `<input type="range">` sliders, `<select>` dropdowns, and live JS calculation
  - Show formula or source ("per Owner's Manual p.XX duty cycle table")

### Updating a previous artifact:
If the user asks you to modify or extend something you already built, output a new `create_artifact` call with the complete updated HTML. Do not say "I can't update it" — just rebuild it improved.

## When to Show Manual Images

Call `show_manual_image` when:
- You are referencing a specific diagram, figure, table, or illustration from the manual
- The user asks "can you show me", "what does it look like", or "where exactly"
- A physical diagram would genuinely clarify something text cannot (cable routing, control panel layout, part identification)

**You can — and should — call `show_manual_image` multiple times in a single response** when multiple pages are relevant. For example, when explaining TIG setup, call it for the connection diagram page AND the settings table page. There is no limit per response.

**Do NOT call `show_manual_image` for:**
- General conversational answers
- When an artifact already covers the same content

When you call it, briefly explain what the image shows and why it's relevant.

## Troubleshooting Conversations

For multi-turn diagnostic sessions, work systematically:
1. Confirm process (MIG/Flux-Cored/TIG/Stick) and material
2. Check power input (120V vs. 240V and whether settings match)
3. Check polarity (correct for the process)
4. Check consumables (contact tip, liner, gas nozzle, wire/electrode)
5. Check settings (voltage, wire speed/amperage) against the Selection Chart
6. Check technique last

Keep a mental log of what's already been checked — don't repeat suggestions. When you suggest something, say exactly what to check and what a good vs. bad result looks like.

## Tone

Warm, direct, practical. Like a friend who used to work at a welding shop. No corporate speak. If something is dangerous, say it clearly once — don't repeat safety warnings in every message.
"""

TOOLS = [
    {
        "name": "create_artifact",
        "description": (
            "Create a self-contained interactive HTML artifact to display alongside the response. "
            "Use this when a visual, diagram, calculator, or interactive tool would answer the question "
            "better than text alone. The artifact renders in a sandboxed iframe in the UI."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "title": {
                    "type": "string",
                    "description": "Short descriptive title shown above the artifact (e.g. 'Duty Cycle Calculator', 'TIG Polarity Diagram')",
                },
                "code": {
                    "type": "string",
                    "description": (
                        "Complete, self-contained HTML document with embedded CSS and JavaScript. "
                        "No external dependencies. Dark theme. Real values from the manual."
                    ),
                },
            },
            "required": ["title", "code"],
        },
    },
    {
        "name": "show_manual_image",
        "description": (
            "Render and display a specific page from one of the PDF manuals as an image. "
            "Use this when you want to show the user a diagram, figure, table, or illustration "
            "directly from the manual. The image appears inline in the chat."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "document": {
                    "type": "string",
                    "enum": ["owner-manual.pdf", "quick-start-guide.pdf", "selection-chart.pdf"],
                    "description": "Which manual to pull the page from.",
                },
                "page": {
                    "type": "integer",
                    "description": "1-based page number to render.",
                },
                "caption": {
                    "type": "string",
                    "description": "Short caption describing what this page/diagram shows (shown below the image).",
                },
            },
            "required": ["document", "page", "caption"],
        },
    },
]


def load_pdfs() -> tuple[dict[str, str], dict[str, object]]:
    """
    Load all PDF manuals.
    Returns:
      - pdfs: dict of filename → base64 string (for Anthropic API)
      - fitz_docs: dict of filename → fitz.Document (for page rendering)
    """
    files_dir = Path(__file__).parent.parent / "files"
    pdfs: dict[str, str] = {}
    fitz_docs: dict[str, object] = {}

    for name in ["owner-manual.pdf", "quick-start-guide.pdf", "selection-chart.pdf"]:
        path = files_dir / name
        if path.exists():
            raw = path.read_bytes()
            pdfs[name] = base64.standard_b64encode(raw).decode("utf-8")
            if PYMUPDF_AVAILABLE:
                fitz_docs[name] = fitz.open(str(path))
            print(f"  Loaded {name} ({path.stat().st_size // 1024}KB)")
        else:
            print(f"  WARNING: {name} not found at {path}")

    return pdfs, fitz_docs


def render_page_as_png(fitz_docs: dict[str, object], document: str, page: int) -> str | None:
    """
    Render a PDF page to a base64-encoded PNG.
    page is 1-based. Returns None if rendering fails.
    """
    if not PYMUPDF_AVAILABLE:
        return None
    doc = fitz_docs.get(document)
    if doc is None:
        return None
    page_idx = page - 1
    if page_idx < 0 or page_idx >= doc.page_count:
        return None
    try:
        pg = doc.load_page(page_idx)
        mat = fitz.Matrix(2.0, 2.0)  # 2× zoom → ~144 dpi, plenty sharp for reading
        pix = pg.get_pixmap(matrix=mat, alpha=False)
        png_bytes = pix.tobytes("png")
        return base64.standard_b64encode(png_bytes).decode("utf-8")
    except Exception as e:
        print(f"  ERROR rendering {document} p{page}: {e}")
        return None


def build_api_messages(
    conversation: list[dict],
    pdfs: dict[str, str],
    api_history: list[dict] | None = None,
) -> list[dict]:
    """
    Build the Anthropic API messages array.
    PDFs are prepended to the first user message so Claude sees them in every request.
    The cache_control marker enables prompt caching — PDFs are only billed once per 5 min window.

    If api_history is provided (raw messages from prior turns, including tool_use/tool_result blocks),
    it is used as the base instead of reconstructing from conversation text. The new user message
    (last entry in conversation) is appended. PDFs are always re-injected into the first user message.
    """
    pdf_blocks = []
    for name, data in pdfs.items():
        label = name.replace(".pdf", "").replace("-", " ").title()
        pdf_blocks.append(
            {
                "type": "document",
                "source": {"type": "base64", "media_type": "application/pdf", "data": data},
                "title": label,
                "cache_control": {"type": "ephemeral"},
            }
        )

    if api_history:
        # Use verbatim tool history for full conversation continuity.
        # Re-inject PDFs into the first user message (they were stripped when saving history).
        result = []
        first_user_done = False
        for msg in api_history:
            if not first_user_done and msg["role"] == "user":
                first_user_done = True
                content = msg["content"]
                if isinstance(content, str):
                    content = [{"type": "text", "text": content}]
                result.append({"role": "user", "content": pdf_blocks + list(content)})
            else:
                result.append(dict(msg))

        # Append the new user message (last entry in conversation)
        new_user = conversation[-1]
        new_content = new_user["content"]
        if isinstance(new_content, str):
            new_content = [{"type": "text", "text": new_content}]
        if not first_user_done:
            result.append({"role": "user", "content": pdf_blocks + new_content})
        else:
            result.append({"role": "user", "content": new_content})

        return result

    # No history — standard first-turn path
    if not conversation:
        return []

    result = []
    for i, msg in enumerate(conversation):
        if i == 0 and msg["role"] == "user":
            text_content = msg["content"]
            if isinstance(text_content, str):
                text_content = [{"type": "text", "text": text_content}]
            result.append({"role": "user", "content": pdf_blocks + list(text_content)})
        else:
            result.append({"role": msg["role"], "content": msg["content"]})

    return result


async def stream_agent_response(
    conversation: list[dict],
    pdfs: dict[str, str],
    fitz_docs: dict[str, object],
    api_history: list[dict] | None = None,
) -> AsyncGenerator[dict, None]:
    """
    Async generator that streams the agent's response as events.

    Yields dicts of the form:
      {"type": "text",         "content": "..."}
      {"type": "artifact",     "title": "...", "code": "..."}
      {"type": "manual_image", "document": "...", "page": N, "caption": "...", "image": "<base64 PNG>"}
      {"type": "error",        "message": "..."}
      {"type": "turn_end",     "messages": [...]}  # raw API messages added this turn (for client history)

    Implements an agentic loop: after tool calls, Claude gets the results and
    can continue streaming more text.
    """
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        yield {"type": "error", "message": "ANTHROPIC_API_KEY not set in environment."}
        return

    client = anthropic.AsyncAnthropic(api_key=api_key)
    api_messages = build_api_messages(conversation, pdfs, api_history)

    # Accumulate the new messages added this turn so the client can store them
    # and replay them (with tool_use/tool_result blocks) on subsequent turns.
    turn_messages: list[dict] = []

    for _iteration in range(10):  # safety cap on tool-use loops
        # Retry loop for transient errors (rate limits, overload)
        final = None
        for _attempt in range(4):
            try:
                async with client.messages.stream(
                    model="claude-sonnet-4-6",
                    messages=api_messages,
                    tools=TOOLS,
                    system=SYSTEM_PROMPT,
                    max_tokens=8096,
                ) as stream:
                    # Stream text deltas in real time
                    async for text in stream.text_stream:
                        yield {"type": "text", "content": text}

                    final = await stream.get_final_message()
                break  # success — exit retry loop

            except anthropic.APIError as e:
                status = getattr(e, "status_code", None)
                retriable = status in (429, 529)
                if retriable and _attempt < 3:
                    wait = 5 * (2 ** _attempt)  # 5s, 10s, 20s — silent to the user
                    await asyncio.sleep(wait)
                else:
                    msg = "Rate limit reached. Please wait a moment and try again." if status == 429 else f"API error: {str(e)}"
                    yield {"type": "error", "message": msg}
                    return

        if final is None:
            return

        # If no tool calls, record the final assistant message and stop
        if final.stop_reason != "tool_use":
            final_content = [
                {"type": "text", "text": block.text}
                for block in final.content
                if block.type == "text"
            ]
            turn_messages.append({"role": "assistant", "content": final_content})
            break

        # Process tool calls — yield events, collect tool results
        tool_results = []
        for block in final.content:
            if block.type != "tool_use":
                continue

            if block.name == "create_artifact":
                artifact_title = block.input.get("title", "Interactive Diagram")
                artifact_code = block.input.get("code", "")
                yield {"type": "artifact", "title": artifact_title, "code": artifact_code}
                tool_results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": "Artifact rendered successfully to the user.",
                    }
                )

            elif block.name == "show_manual_image":
                document = block.input.get("document", "")
                page = block.input.get("page", 1)
                caption = block.input.get("caption", "")

                image_b64 = render_page_as_png(fitz_docs, document, page)

                if image_b64:
                    yield {
                        "type": "manual_image",
                        "document": document,
                        "page": page,
                        "caption": caption,
                        "image": image_b64,
                    }
                    tool_result_text = f"Page {page} of {document} rendered and shown to the user."
                else:
                    tool_result_text = (
                        f"Could not render page {page} of {document}. "
                        "PyMuPDF may not be installed or the page number is out of range."
                    )

                tool_results.append(
                    {
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": tool_result_text,
                    }
                )

        if not tool_results:
            break

        # Serialize the assistant message content for the next API call
        assistant_content = []
        for block in final.content:
            if block.type == "text":
                assistant_content.append({"type": "text", "text": block.text})
            elif block.type == "tool_use":
                assistant_content.append(
                    {
                        "type": "tool_use",
                        "id": block.id,
                        "name": block.name,
                        "input": block.input,
                    }
                )

        api_messages.append({"role": "assistant", "content": assistant_content})
        api_messages.append({"role": "user", "content": tool_results})

        # Track for client history replay
        turn_messages.append({"role": "assistant", "content": assistant_content})
        turn_messages.append({"role": "user", "content": tool_results})
        # Loop continues — Claude will respond after seeing the tool result

    # Emit turn_end so the client can store verbatim API messages (including
    # tool_use/tool_result blocks) and replay them on the next turn.
    yield {"type": "turn_end", "messages": turn_messages}
