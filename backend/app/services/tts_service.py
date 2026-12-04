from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
import io
import logging
import os
import subprocess
import tempfile
from typing import Optional
import certifi
import edge_tts
from gtts import gTTS
import httpx

from app.core.config import get_settings
from app.services.translation_service import SUPPORTED_LANGUAGES

logger = logging.getLogger(__name__)

# Ensure aiohttp/edge-tts finds CA certificates cleanly on Windows Python 3.14+ and Linux
os.environ.setdefault("SSL_CERT_FILE", certifi.where())

# Verified Male & Female Microsoft Neural Voices per supported language
NEURAL_VOICES: dict[str, dict[str, list[dict[str, str]]]] = {
    "en": {
        "male": [
            {"id": "en-US-GuyNeural", "label": "Guy (US Male Neural)"},
            {"id": "en-IN-PrabhatNeural", "label": "Prabhat (IN Male Neural)"},
        ],
        "female": [
            {"id": "en-US-JennyNeural", "label": "Jenny (US Female Neural)"},
            {"id": "en-IN-NeerjaNeural", "label": "Neerja (IN Female Neural)"},
        ],
    },
    "kn": {
        "male": [{"id": "kn-IN-GaganNeural", "label": "Gagan (Kannada Male)"}],
        "female": [{"id": "kn-IN-SapnaNeural", "label": "Sapna (Kannada Female)"}],
    },
    "hi": {
        "male": [{"id": "hi-IN-MadhurNeural", "label": "Madhur (Hindi Male)"}],
        "female": [{"id": "hi-IN-SwaraNeural", "label": "Swara (Hindi Female)"}],
    },
    "te": {
        "male": [{"id": "te-IN-MohanNeural", "label": "Mohan (Telugu Male)"}],
        "female": [{"id": "te-IN-ShrutiNeural", "label": "Shruti (Telugu Female)"}],
    },
    "ta": {
        "male": [{"id": "ta-IN-ValluvarNeural", "label": "Valluvar (Tamil Male)"}],
        "female": [{"id": "ta-IN-PallaviNeural", "label": "Pallavi (Tamil Female)"}],
    },
    "ml": {
        "male": [{"id": "ml-IN-MidhunNeural", "label": "Midhun (Malayalam Male)"}],
        "female": [{"id": "ml-IN-SobhanaNeural", "label": "Sobhana (Malayalam Female)"}],
    },
    "mr": {
        "male": [{"id": "mr-IN-ManoharNeural", "label": "Manohar (Marathi Male)"}],
        "female": [{"id": "mr-IN-AarohiNeural", "label": "Aarohi (Marathi Female)"}],
    },
    "bn": {
        "male": [{"id": "bn-IN-BashkarNeural", "label": "Bashkar (Bengali Male)"}],
        "female": [{"id": "bn-IN-TanishaaNeural", "label": "Tanishaa (Bengali Female)"}],
    },
    "gu": {
        "male": [{"id": "gu-IN-NiranjanNeural", "label": "Niranjan (Gujarati Male)"}],
        "female": [{"id": "gu-IN-DhwaniNeural", "label": "Dhwani (Gujarati Female)"}],
    },
    "pa": {
        # Punjabi uses gTTS + client pitch tuning when Edge Neural voice is unavailable
        "male": [],
        "female": [],
    },
    "ur": {
        "male": [{"id": "ur-PK-AsadNeural", "label": "Asad (Urdu Male)"}],
        "female": [{"id": "ur-PK-UzmaNeural", "label": "Uzma (Urdu Female)"}],
    },
    "es": {
        "male": [{"id": "es-ES-AlvaroNeural", "label": "Alvaro (Spanish Male)"}],
        "female": [{"id": "es-ES-ElviraNeural", "label": "Elvira (Spanish Female)"}],
    },
    "fr": {
        "male": [{"id": "fr-FR-HenriNeural", "label": "Henri (French Male)"}],
        "female": [{"id": "fr-FR-DeniseNeural", "label": "Denise (French Female)"}],
    },
    "de": {
        "male": [{"id": "de-DE-ConradNeural", "label": "Conrad (German Male)"}],
        "female": [{"id": "de-DE-KatjaNeural", "label": "Katja (German Female)"}],
    },
    "ar": {
        "male": [{"id": "ar-SA-HamedNeural", "label": "Hamed (Arabic Male)"}],
        "female": [{"id": "ar-SA-ZariyahNeural", "label": "Zariyah (Arabic Female)"}],
    },
    "ja": {
        "male": [{"id": "ja-JP-KeitaNeural", "label": "Keita (Japanese Male)"}],
        "female": [{"id": "ja-JP-NanamiNeural", "label": "Nanami (Japanese Female)"}],
    },
    "zh": {
        "male": [{"id": "zh-CN-YunxiNeural", "label": "Yunxi (Chinese Male)"}],
        "female": [{"id": "zh-CN-XiaoxiaoNeural", "label": "Xiaoxiao (Chinese Female)"}],
    },
}


def list_voices_for_language(language: Optional[str] = None) -> dict:
    if language:
        return {language: NEURAL_VOICES.get(language, {"male": [], "female": []})}
    return NEURAL_VOICES


def _select_edge_voice(language: str, voice_gender: str, voice_name: Optional[str] = None) -> Optional[str]:
    lang_voices = NEURAL_VOICES.get(language)
    if not lang_voices:
        return None
    gender_key = "male" if voice_gender.lower() == "male" else "female"
    candidates = lang_voices.get(gender_key) or []
    if voice_name:
        for item in candidates:
            if item["id"] == voice_name:
                return item["id"]
    if candidates:
        return candidates[0]["id"]
    return None


def _run_edge_tts_bytes(text: str, voice_id: str, speech_rate: float) -> bytes:
    import asyncio

    pct = max(-45, min(60, round((speech_rate - 1.0) * 100)))
    rate_str = f"{pct:+d}%"

    async def _synth() -> bytes:
        comm = edge_tts.Communicate(text=text, voice=voice_id, rate=rate_str)
        buf = io.BytesIO()
        async for chunk in comm.stream():
            if chunk.get("type") == "audio":
                buf.write(chunk["data"])
        return buf.getvalue()

    data = asyncio.run(_synth())
    if not data:
        raise RuntimeError("Edge TTS returned empty audio stream")
    return data


def _run_gtts_bytes(text: str, lang: str, slow: bool) -> bytes:
    tts = gTTS(text=text, lang=lang, slow=slow)
    buf = io.BytesIO()
    tts.write_to_fp(buf)
    return buf.getvalue()


def _windows_offline_wav_bytes(text: str, speech_rate: float, voice_gender: str = "female") -> Optional[bytes]:
    """Generate offline WAV audio via built-in Windows System.Speech when offline."""
    if os.name != "nt":
        return None
    rate_int = max(-5, min(5, round((speech_rate - 1.0) * 6)))
    gender_hint = "Male" if voice_gender.lower() == "male" else "Female"
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
        wav_path = tmp.name
    try:
        ps_script = (
            "Add-Type -AssemblyName System.Speech; "
            "$s = New-Object System.Speech.Synthesis.SpeechSynthesizer; "
            f"try {{ $s.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::{gender_hint}) }} catch {{}}; "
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
    voice_name: Optional[str] = None,
    speech_rate: float = 1.0,
    speech_volume: float = 1.0,
    requested_provider: Optional[str] = None,
) -> dict:
    settings = get_settings()
    provider = (requested_provider or settings.TTS_PROVIDER or "auto").lower()
    lang_info = SUPPORTED_LANGUAGES.get(language, SUPPORTED_LANGUAGES["en"])
    locale = lang_info["bcp47"]
    normalized_gender = "male" if voice_gender.lower() == "male" else "female"

    if provider == "openai" and settings.OPENAI_API_KEY:
        try:
            voice_id = "onyx" if normalized_gender == "male" else "nova"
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
                "voice_gender": normalized_gender,
                "voice_used": voice_id,
                "speech_rate": speech_rate,
                "speech_volume": speech_volume,
                "warning": None,
            }
        except Exception as exc:
            logger.warning("OpenAI TTS failed, falling back: %s", exc)

    # 1. Primary Neural TTS (Edge TTS): authentic Male AND Female neural voices across languages
    if provider in ("auto", "edge_tts"):
        edge_voice = _select_edge_voice(language, normalized_gender, voice_name)
        if edge_voice:
            try:
                with ThreadPoolExecutor(max_workers=1) as pool:
                    future = pool.submit(_run_edge_tts_bytes, text, edge_voice, speech_rate)
                    audio_bytes = future.result(timeout=5.0)
                return {
                    "mode": "server_audio",
                    "provider": "edge_neural",
                    "language": language,
                    "locale": locale,
                    "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
                    "mime_type": "audio/mpeg",
                    "text": text,
                    "voice_gender": normalized_gender,
                    "voice_used": edge_voice,
                    "speech_rate": speech_rate,
                    "speech_volume": speech_volume,
                    "warning": None,
                }
            except (FuturesTimeoutError, Exception) as exc:
                logger.warning("Edge Neural TTS unavailable (%s); trying gTTS/offline fallback.", exc)

    # 2. Secondary MP3 fallback: gTTS (covers all 17 languages including Punjabi pa)
    if provider in ("auto", "gtts", "edge_tts"):
        try:
            gtts_lang = "zh-CN" if language == "zh" else language
            with ThreadPoolExecutor(max_workers=1) as pool:
                future = pool.submit(_run_gtts_bytes, text, gtts_lang, speech_rate < 0.8)
                audio_bytes = future.result(timeout=4.0)
            return {
                "mode": "server_audio",
                "provider": "gtts",
                "language": language,
                "locale": locale,
                "audio_base64": base64.b64encode(audio_bytes).decode("ascii"),
                "mime_type": "audio/mpeg",
                "text": text,
                "voice_gender": normalized_gender,
                "voice_used": f"gtts-{gtts_lang}",
                "speech_rate": speech_rate,
                "speech_volume": speech_volume,
                "warning": None,
            }
        except (FuturesTimeoutError, Exception) as exc:
            logger.warning("gTTS unavailable/timed out (%s); trying offline fallback.", exc)
            if language == "en":
                wav_bytes = _windows_offline_wav_bytes(text, speech_rate, normalized_gender)
                if wav_bytes:
                    return {
                        "mode": "server_audio",
                        "provider": "windows_sapi_offline",
                        "language": language,
                        "locale": locale,
                        "audio_base64": base64.b64encode(wav_bytes).decode("ascii"),
                        "mime_type": "audio/wav",
                        "text": text,
                        "voice_gender": normalized_gender,
                        "voice_used": f"Windows SAPI ({normalized_gender})",
                        "speech_rate": speech_rate,
                        "speech_volume": speech_volume,
                        "warning": "Offline mode: generated audio using local Windows speech engine.",
                    }
            return _browser_fallback(
                text,
                language,
                locale,
                normalized_gender,
                speech_rate,
                speech_volume,
                warning="Cloud neural audio unreachable; using device browser speech synthesis.",
            )

    warning = None
    if provider in ("openai", "elevenlabs") and not (settings.OPENAI_API_KEY or settings.ELEVENLABS_API_KEY):
        warning = f"Provider '{provider}' requires an API key in .env; using browser SpeechSynthesis fallback."

    return _browser_fallback(text, language, locale, normalized_gender, speech_rate, speech_volume, warning=warning)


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
        "voice_used": f"browser-{voice_gender}",
        "speech_rate": speech_rate,
        "speech_volume": speech_volume,
        "warning": warning,
    }
