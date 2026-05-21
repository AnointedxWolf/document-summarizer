const uploadSection = document.getElementById("upload-section");
const uploadZone = document.getElementById("upload-zone");
const fileInput = document.getElementById("file-input");
const errorBox = document.getElementById("error-box");
const processingSection = document.getElementById("processing-section");
const processingLabel = document.getElementById("processing-label");
const resultSection = document.getElementById("result-section");
const docFilename = document.getElementById("doc-filename");
const docPages = document.getElementById("doc-pages");
const summaryOutput = document.getElementById("summary-output");
const copyBtn = document.getElementById("copy-btn");
const newBtn = document.getElementById("new-btn");

marked.use({ breaks: true });

let summaryText = "";

function setState(s) {
  uploadSection.hidden = s !== "idle" && s !== "error";
  processingSection.hidden = s !== "uploading";
  resultSection.hidden = s !== "streaming" && s !== "done";
  errorBox.hidden = s !== "error";

  if (s === "streaming") {
    summaryOutput.classList.add("cursor");
    copyBtn.disabled = true;
  } else if (s === "done") {
    summaryOutput.classList.remove("cursor");
    copyBtn.disabled = false;
  }
}

// ── Drag & drop ──────────────────────────────────────────────────────────────

uploadZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadZone.classList.add("drag-over");
});

uploadZone.addEventListener("dragleave", (e) => {
  if (!uploadZone.contains(e.relatedTarget)) {
    uploadZone.classList.remove("drag-over");
  }
});

uploadZone.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
});

uploadZone.addEventListener("click", () => fileInput.click());

uploadZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});

fileInput.addEventListener("change", () => {
  if (fileInput.files[0]) processFile(fileInput.files[0]);
  fileInput.value = "";
});

// ── Buttons ──────────────────────────────────────────────────────────────────

copyBtn.addEventListener("click", async () => {
  await navigator.clipboard.writeText(summaryText);
  copyBtn.textContent = "Copied!";
  copyBtn.classList.add("copied");
  setTimeout(() => {
    copyBtn.textContent = "Copy summary";
    copyBtn.classList.remove("copied");
  }, 2000);
});

newBtn.addEventListener("click", () => {
  summaryText = "";
  summaryOutput.innerHTML = "";
  docFilename.textContent = "";
  docPages.textContent = "";
  copyBtn.textContent = "Copy summary";
  copyBtn.classList.remove("copied");
  setState("idle");
});

// ── Core logic ────────────────────────────────────────────────────────────────

async function processFile(file) {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    showError("Only PDF files are supported. Please select a .pdf file.");
    return;
  }

  summaryText = "";
  summaryOutput.innerHTML = "";
  setState("uploading");
  processingLabel.textContent = `Reading ${file.name}…`;

  const formData = new FormData();
  formData.append("file", file);

  try {
    const res = await fetch("/api/summarize", {
      method: "POST",
      body: formData,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
      throw new Error(err.detail || `HTTP ${res.status}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() || "";

      for (const evt of events) {
        const line = evt.split("\n").find((l) => l.startsWith("data: "));
        if (!line) continue;
        const data = JSON.parse(line.slice(6));

        if (data.type === "meta") {
          docFilename.textContent = data.filename;
          docPages.textContent = `${data.pages} ${data.pages === 1 ? "page" : "pages"}`;
          setState("streaming");
        } else if (data.type === "delta") {
          summaryText += data.text;
          summaryOutput.innerHTML = marked.parse(summaryText);
          summaryOutput.scrollTop = summaryOutput.scrollHeight;
        } else if (data.type === "done") {
          setState("done");
        } else if (data.type === "error") {
          throw new Error(data.message);
        }
      }
    }
  } catch (err) {
    showError(err.message);
  }
}

function showError(msg) {
  errorBox.textContent = `Error: ${msg}`;
  setState("error");
}

setState("idle");
