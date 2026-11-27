# GESTUREVOICE AI

> **Your Actions. Your Voice. Your Freedom.**
> Giving every person a voice through personalized AI gesture recognition and multilingual speech.

GESTUREVOICE AI is a full-stack assistive communication platform that enables people who cannot speak or have difficulty speaking to teach the AI their own custom hand and upper-body gestures, assign meanings in 17 languages, and have the AI recognize and speak for them in real time.

## Core Capabilities

- **On-Device MediaPipe Landmark Detection**: Real-time `HandLandmarker` (21-point 3D hand tracking) and `PoseLandmarker` (upper-body posture) running locally in the browser. Raw camera video is never uploaded or stored by default.
- **7-Step Personal Gesture Training Studio**: Record multiple samples under varied distances, speeds, and lighting; extract scale-invariant & translation-invariant normalized features; build temporal DTW + static cosine prototypes; and test immediately.
- **Live AI Gesture Recognition**: Supports static and movement gestures, configurable confidence thresholds, hold-deduplication & cooldown protection, `Unknown Gesture` feedback & correction, and live **Conversation Mode** bubbles.
- **17-Language Translation & TTS Engine**: Supports English, Kannada, Hindi, Telugu, Tamil, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Urdu, Spanish, French, German, Arabic, Japanese, and Chinese with DB caching, verified offline phrasebook, browser SpeechSynthesis, and configurable server-side TTS (`gTTS`, OpenAI).
- **Offline Recognition Mode**: Caches trained gesture prototypes locally so supported gestures continue working without internet connectivity.
- **Text-to-Voice & Quick Phrases**: Accessible typing + 10 one-tap daily phrases.
- **Emergency SOS Assistance**: Custom emergency gestures, emergency contacts CRUD, one-tap `tel:` call links, and explicit confirmation modal before preparing SOS alerts or optional GPS location sharing.
- **Accessibility & Family Mode**: High-contrast mode, extra-large interactive controls, multiple voice profiles, JSON data export, and full account security.

## Quick Start

1. **Backend**:
   ```bash
   cd backend
   .venv\Scripts\python -m alembic upgrade head
   .venv\Scripts\python -m uvicorn app.main:app --reload --port 8000
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm run dev
   ```
3. Visit `http://localhost:5173`.

See [docs/API.md](docs/API.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for API details, testing, and PostgreSQL production deployment.
