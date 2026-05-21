import json
import os
from pathlib import Path

import fitz  # PyMuPDF
import truststore
truststore.inject_into_ssl()

from anthropic import Anthropic
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

PROJECT_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_ROOT / ".env", override=True)

API_KEY = os.getenv("ANTHROPIC_API_KEY")
if not API_KEY:
    raise RuntimeError("ANTHROPIC_API_KEY is not set. Copy .env.example to .env and add your key.")

MODEL = "claude-sonnet-4-6"
MAX_TOKENS = 2048
MAX_FILE_MB = 20

client = Anthropic(api_key=API_KEY)
app = FastAPI(title="Document Summarizer")

FRONTEND_DIR = PROJECT_ROOT / "frontend"

SYSTEM_PROMPT = (
    "You are a document summarization assistant. When given document text, produce a clear, "
    "well-structured summary. Lead with a 1–2 sentence overview of what the document is and "
    "its purpose. Then cover the key points, findings, or arguments — use headers or bullet "
    "points as appropriate for the content type. Close with any notable conclusions or "
    "recommendations. Match the summary length to the document's complexity."
)


@app.post("/api/summarize")
async def summarize(file: UploadFile = File(...)):
    filename = file.filename or "document.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    contents = await file.read()
    if len(contents) / (1024 * 1024) > MAX_FILE_MB:
        raise HTTPException(status_code=413, detail=f"File too large. Maximum is {MAX_FILE_MB} MB.")

    try:
        doc = fitz.open(stream=contents, filetype="pdf")
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Could not open PDF: {e}")

    if doc.is_encrypted:
        doc.close()
        raise HTTPException(
            status_code=422,
            detail="This PDF is password-protected. Please provide an unlocked copy.",
        )

    page_count = doc.page_count
    text = "\n\n".join(page.get_text() for page in doc)
    doc.close()

    if not text.strip():
        raise HTTPException(
            status_code=422,
            detail=(
                "No extractable text found. This PDF may be scanned or image-only "
                "and cannot be summarized without OCR."
            ),
        )

    def event_stream():
        yield f"data: {json.dumps({'type': 'meta', 'filename': filename, 'pages': page_count})}\n\n"
        try:
            with client.messages.stream(
                model=MODEL,
                max_tokens=MAX_TOKENS,
                system=SYSTEM_PROMPT,
                messages=[{"role": "user", "content": f"Summarize this document:\n\n{text}"}],
            ) as stream:
                for chunk in stream.text_stream:
                    yield f"data: {json.dumps({'type': 'delta', 'text': chunk})}\n\n"
            yield f"data: {json.dumps({'type': 'done'})}\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
