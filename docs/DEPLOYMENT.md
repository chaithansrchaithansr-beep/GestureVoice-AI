# GESTUREVOICE AI — Deployment & Database Migration Guide

## 1. Local Development Setup

### Backend (FastAPI + SQLite)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Frontend (React + Vite + TypeScript)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` and `/uploads` to `http://127.0.0.1:8000`.

## 2. Production PostgreSQL & Docker Deployment

1. Copy `.env.example` to `.env` and set strong values for:
   - `SECRET_KEY`
   - `POSTGRES_PASSWORD`
   - `DATABASE_URL=postgresql+psycopg://gesturevoice:<password>@postgres:5432/gesturevoice_db`
   - Optional translation/TTS API keys (`GOOGLE_TRANSLATE_API_KEY`, `OPENAI_API_KEY`, etc.)
2. Run database migrations:
   ```bash
   cd backend
   alembic upgrade head
   ```
3. Launch full stack with Docker Compose:
   ```bash
   docker compose up --build -d
   ```

## 3. Translation & TTS Provider Configuration
- **Translation**:
  - `builtin_mymemory` (default): Uses verified offline phrasebook across all 17 languages + DB translation cache + MyMemory API fallback.
  - `google`: Set `TRANSLATION_PROVIDER=google` and `GOOGLE_TRANSLATE_API_KEY=...`.
  - `libretranslate`: Set `TRANSLATION_PROVIDER=libretranslate` and `LIBRETRANSLATE_URL=...`.
  - `offline_only`: Uses only local phrasebook & cached DB translations.
- **TTS**:
  - `browser` (default): Zero-key client-side Web Speech API (`SpeechSynthesis`) with voice selection, rate, and volume controls.
  - `gtts`: Server-side MP3 synthesis via Google Text-to-Speech.
  - `openai`: Set `TTS_PROVIDER=openai` and `OPENAI_API_KEY=...`.
