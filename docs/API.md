# GESTUREVOICE AI — REST & WebSocket API Reference

Base URL: `/api` (Swagger interactive docs available at `http://localhost:8000/docs`).

All endpoints except `/health`, `/api/auth/register`, `/api/auth/login`, `/api/auth/forgot-password`, and `/api/auth/reset-password` require `Authorization: Bearer <jwt_token>`.

## Authentication
- `POST /api/auth/register` — Create user account + profile + default settings & voice profile.
- `POST /api/auth/login` — Authenticate and receive JWT bearer token.
- `GET /api/auth/me` — Fetch authenticated user and profile.
- `PUT /api/auth/profile` — Update display name, bio, preferred language, accessibility needs.
- `POST /api/auth/profile/avatar` — Upload PNG/JPEG/WebP avatar image (`MAX_UPLOAD_MB` enforced).
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password` — Reset token workflow.
- `POST /api/auth/change-password` — Change password with current password verification.
- `DELETE /api/auth/account` — Permanently delete account and all gesture data.

## Gestures & Custom AI Training
- `POST /api/gestures` — Create gesture definition and auto-cache translation.
- `GET /api/gestures` — List user gestures (`q`, `category`, `trained_only`, `skip`, `limit`).
- `GET /api/gestures/{id}` — Get gesture details with recorded samples.
- `PUT /api/gestures/{id}` — Update gesture properties and re-translate if message/language changed.
- `DELETE /api/gestures/{id}` — Delete gesture and associated samples/landmarks.
- `POST /api/gestures/{id}/duplicate` — Clone gesture and its training samples.
- `POST /api/gestures/{id}/samples` — Upload normalized hand & pose landmark frame sequence.
- `POST /api/gestures/{id}/train` — Compute static + temporal DTW prototype and SVG preview.
- `POST /api/gestures/{id}/test` — Test live frames specifically against one gesture.
- `POST /api/gestures/recognize` — Match live landmark frames against all trained user gestures.
- `POST /api/gestures/feedback` — Log prediction confirmation or correction.
- `WS /api/ws/recognize?token=<jwt>` — Real-time WebSocket landmark recognition stream.

## Multilingual Translation, TTS & History
- `GET /api/languages` — List all 17 supported languages.
- `POST /api/translate` — Translate text using DB cache, verified offline phrasebook, or configured provider.
- `POST /api/speech/generate` — Generate server audio (`gtts` / `openai`) or return `browser_tts` metadata.
- `GET /api/communication/history` / `POST /api/communication/history` / `DELETE /api/communication/history`
- `GET /api/voice-profiles` / `POST /api/voice-profiles` / `DELETE /api/voice-profiles/{id}`

## Settings, Emergency & Assistant
- `GET /api/settings` / `PUT /api/settings` — Read/update user settings, privacy, and accessibility modes.
- `GET /api/export` — Export complete personal gesture library & settings JSON.
- `GET /api/emergency/contacts` / `POST /api/emergency/contacts` / `PUT /api/emergency/contacts/{id}` / `DELETE /api/emergency/contacts/{id}`
- `POST /api/emergency/dispatch` — Requires `user_confirmed: true`; translates & logs SOS alert without auto-contacting silently.
- `GET /api/assistant/presets` / `POST /api/assistant/suggest` — Assistive communication helper.
