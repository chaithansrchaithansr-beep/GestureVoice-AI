from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import io
import logging
import os
import subprocess
import tempfile
from typing import Optional
import httpx
from gtts import gTTS

from app.core.config import get_settings
from app.services.translation_service import SUPPORTED_LANGUAGES

logger = logging.getLogger(__name__)


def _run_gtts_bytes(text: str, lang: str, slow: bool) -> bytes:
    tts = gTTS(text=text, lang=lang, slow=slow)
    buf = io.BytesIO()
    tts.write_to_fp(buf)
    return buf.getvalue()


def _windows_offline_wav_bytes(text: str, speech_rate: float) -> Optional[bytes]:
    """Generate offline WAV audio via built-in Windows System.Speech when offline."""
    if os.name != "nt":
        return None
    rate_int = max(-5, min(5, round((speech_rate - 1.0) * 6)))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = tmp.name
    try:
        ps_script = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"$s.Rate = {rate_int}; "
            f"$s.SetOutputToWaveFile('{wav_path.replace(chr(39), chr(39) * 2)}'); "
            f"$s.Speak($env:GV_SPEAK_TEXT); "
            "$s.Dispose()"
        )
        env = os.environ.copy()
        env["GV_SPEAK_TEXT"] = text
        subprocess.run(
            ["powershell", "-NoProfile", "-NonInteractive", "-Command", ps_script],
            env=env,
            check=True,
            timeout=4.0,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        with open(wav_path, "rb") as f:
            data = f.read()
        return data if len(data) > 100 else None
    except Exception as exc:
        logger.debug("Windows offline SpeechSynthesizer fallback skipped: %s", exc)
        return None
    finally:
        try:
            os.remove(wav_path)
        except OSError:
            pass


def generate_speech_payload(
    text: str,
    language: str = "en",
    voice_gender: str = "female",
    speech_rate: float = 1.0,
    speech_volume: float = 1.0,
    requested_provider: Optional[str] = None,
) -> dict:
    settings = get_settings()
    provider = (requested_provider or settings.TTS_PROVIDER or "auto").lower()
    lang_info = SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["en"])
    locale = lang_info["bcp47"]

    if provider == "openai" and settings.OPENAI_API_KEY:
        try:
            voice_id = "alloy" if voice_gender == "male" else "nova"
            resp = httpx.post(
                "https://api.openai.com/v1/audio/speech",
                headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                json={"model": "gpt-4o-mini-tts", "voice": voice_id, "input": text, "speed": speech_rate},
                timeout=6.0,
            )
            resp.raise_for_status()
            encoded = base64.b64encode(resp.content).decode("ascii")
            return {
                "mode": "server_audio",
                "provider": "openai",
                "language": language,
                "locale": locale,
                "audio_base64": encoded,
                "mime_type": "audio/mpeg",
                "text": text,
                "voice_gender": voice_gender,
                "speech_rate": speech_rate,
                "speech_volume": speech_volume,
                "warning": None,
            }
        except Exception as exc:
            logger.warning("OpenAI TTS failed, falling back: %s", exc)

    # 'auto' or 'gtts' generates native MP3 audio for all 17 languages via gTTS (with a strict 4s timeout),
    # then falls back to Windows offline WAV or browser SpeechSynthesis if offline.
    if provider in ("auto", "gtts"):
        try:
            gtts_lang = "zh-CN" if language == "zh" else language
            with ThreadPoolExecutor(max_workers=1) as pool:
                future = pool.submit(_run_gtts_bytes, text, gtts_lang, speech_rate < 0.8)
                audio_bytes = future.result(timeout=4.0)
            encoded = base64.b64encode(audio_bytes).decode("ascii")
            return {
                "mode": "server_audio",
                "provider": "gtts",
                "language": language,
                "locale": locale,
                "audio_base64": encoded,
                "mime_type": "audio/mpeg",
                "text": text,
                "voice_gender": voice_gender,
                "speech_rate": speech_rate,
                "speech_volume": speech_volume,
                "warning": None,
            }
        except (FuturesTimeoutError, Exception) as exc:
            logger.warning("gTTS unavailable/timed out (%s); trying fallback.", exc)
            if language == "en":
                wav_bytes = _windows_offline_wav_bytes(text, speech_rate)
                if wav_bytes:
                    return {
                        "mode": "server_audio",
                        "provider": "windows_sapi_offline",
                        "language": language,
                        "locale": locale,
                        "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
                        "mime_type": "audio/wav",
                        "text": text,
                        "voice_gender": voice_gender,
                        "speech_rate": speech_rate,
                        "speech_volume": speech_volume,
                        "warning": "Offline mode: generated audio using local Windows speech engine.",
                    }
            return _browser_fallback(
                text,
                language,
                locale,
                voice_gender,
                speech_rate,
                speech_volume,
                warning="Cloud MP3 audio unreachable; using device browser speech synthesis.",
            )

    warning = None
    if provider in ("openai", "elevenlabs") and not (settings.OPENAI_API_KEY or settings.ELEVENLABS_API_KEY):
        warning = f"Provider '{provider}' requires an API key in .env; using browser SpeechSynthesis fallback."

    return _browser_fallback(text, language, locale, voice_gender, speech_rate, speech_volume, warning=warning)


def _browser_fallback(
    text: str,
    language: str,
    locale: str,
    voice_gender: str,
    speech_rate: float,
    speech_volume: float,
    warning: Optional[str] = None,
) -> dict:
    return {
        "mode": "browser_tts",
        "provider": "browser_speech_synthesis",
        "language": language,
        "locale": locale,
        "audio_base64": None,
        "mime_type": None,
        "text": text,
        "voice_gender": voice_gender,
        "speech_rate": speech_rate,
        "speech_volume": speech_volume,
        "warning": warning,
    }
