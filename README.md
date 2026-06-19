# E-book Manager (Local PDF Library)

Simple in-browser ebook manager using **HTML/CSS/JS** and **PDF.js**.

## What it does
- Upload one or more **PDF** files
- Shows them in a local library list
- Renders pages in a canvas reader (Prev/Next + page number + zoom)
- Stores uploaded PDFs in **your browser** via `localStorage`

## Run
Because this is plain HTML, you can open:
- `ebook-manager/index.html`

If your browser blocks worker/scripts due to local file restrictions, start a tiny local server instead:

### Using Python
From this repo root:
```bash
python -m http.server 8080
```
Then open:
- http://localhost:8080/ebook-manager/index.html

## Notes
- `localStorage` has size limits. Large PDFs may fail to upload.
- Clear removes PDFs from this browser/device.

