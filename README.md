# Document Summarizer

Upload any PDF and get a clear, structured summary powered by Claude. Text streams in token by token — no waiting for the full response.

## Features

- **PDF upload** — drag & drop or file picker; up to 20 MB
- **Streaming summary** — output appears token by token via Server-Sent Events
- **Markdown rendering** — headings, bullet points, and emphasis render properly
- **Document metadata** — filename and page count displayed above the summary
- **Copy to clipboard** — one-click copy when the summary is complete
- **Mobile-friendly** — responsive layout that works on phone or desktop

## Tech Stack

- **Backend:** Python 3.11+, FastAPI, Uvicorn, [`anthropic`](https://github.com/anthropics/anthropic-sdk-python) SDK, [`PyMuPDF`](https://pymupdf.readthedocs.io/) for PDF text extraction
- **Frontend:** Vanilla HTML / CSS / JavaScript, [`marked`](https://github.com/markedjs/marked) for markdown rendering
- **Streaming:** Server-Sent Events over HTTP

## Getting Started

### 1. Clone and enter the repo

```bash
git clone https://github.com/<your-username>/document-summarizer.git
cd document-summarizer
```

### 2. Set up your API key

Copy the example env file and add your Anthropic API key (get one at [console.anthropic.com](https://console.anthropic.com)):

```bash
cp .env.example .env
# then edit .env and replace the placeholder
```

### 3. Install dependencies

```bash
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

pip install -r requirements.txt
```

### 4. Run it

```bash
uvicorn backend.main:app --reload
```

Open [http://localhost:8000](http://localhost:8000), drop in a PDF, and read the summary.

## Project Structure

```
document-summarizer/
├── backend/
│   └── main.py          # FastAPI app + /api/summarize SSE endpoint
├── frontend/
│   ├── index.html       # Upload UI shell
│   ├── style.css        # Dark theme styling
│   └── app.js           # Upload handling, SSE streaming, markdown rendering
├── .env.example         # Template for API key
├── .gitignore
├── requirements.txt
└── README.md
```

## How It Works

1. The frontend POSTs the PDF as `multipart/form-data` to `POST /api/summarize`.
2. The backend extracts text with PyMuPDF and validates the document (file type, size, encryption, extractable text).
3. The backend opens a streaming connection to Claude and forwards each token as a Server-Sent Event.
4. The frontend reads the stream, appends each token, and re-renders the markdown live.

## Supported Files

- **Text-based PDFs** — works with most documents, reports, research papers, and slide exports
- **Password-protected PDFs** — not supported; provide an unlocked copy
- **Scanned / image-only PDFs** — not supported without OCR; most modern PDFs are text-based

## Configuration

Model and token limit are set at the top of [`backend/main.py`](backend/main.py):

```python
MODEL = "claude-sonnet-4-6"
MAX_TOKENS = 2048
```

Swap `claude-sonnet-4-6` for `claude-opus-4-7` for higher-quality responses, or `claude-haiku-4-5-20251001` for faster and cheaper ones.

## License

MIT
