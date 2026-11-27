def _headers(client):
    res = client.post(
        "/api/auth/register",
        json={
            "email": "comm@gesturevoice.ai",
            "full_name": "Comm Tester",
            "password": "Password1234",
            "preferred_language": "hi",
        },
    )
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_translation_speech_settings_and_emergency_confirmation(client):
    headers = _headers(client)

    # Built-in offline phrasebook translation
    tr = client.post(
        "/api/translate",
        headers=headers,
        json={"text": "I need help.", "source_language": "en", "target_language": "kn"},
    )
    assert tr.status_code == 200
    assert tr.json()["translated_text"] == "ನನಗೆ ಸಹಾಯ ಬೇಕು."

    # Offline fallback on unknown phrase must flag untranslated instead of returning fake translation
    tr_off = client.post(
        "/api/translate",
        headers=headers,
        json={
            "text": "Unique custom sentence 987",
            "source_language": "en",
            "target_language": "kn",
            "offline_only": True,
        },
    )
    assert tr_off.status_code == 200
    assert tr_off.json()["is_fallback_untranslated"] is True
    assert tr_off.json()["warning"] is not None

    # Speech payload (explicit browser mode + default auto gTTS mode check)
    sp = client.post(
        "/api/speech/generate",
        headers=headers,
        json={"text": "नमस्ते", "language": "hi", "provider": "browser"},
    )
    assert sp.status_code == 200
    assert sp.json()["mode"] == "browser_tts"
    assert sp.json()["locale"] == "hi-IN"

    sp_auto = client.post(
        "/api/speech/generate",
        headers=headers,
        json={"text": "ನನಗೆ ನೀರು ಬೇಕು.", "language": "kn"},
    )
    assert sp_auto.status_code == 200
    assert sp_auto.json()["mode"] in ("server_audio", "browser_tts")
    assert sp_auto.json()["locale"] == "kn-IN"

    # Settings update + data export
    upd_s = client.put(
        "/api/settings",
        headers=headers,
        json={"accessibility_mode": True, "offline_mode": True},
    )
    assert upd_s.status_code == 200
    assert upd_s.json()["accessibility_mode"] is True

    exp = client.get("/api/export", headers=headers)
    assert exp.status_code == 200
    assert exp.json()["user"]["email"] == "comm@gesturevoice.ai"

    # Emergency contacts + explicit confirmation requirement + direct WhatsApp URI
    ec = client.post(
        "/api/emergency/contacts",
        headers=headers,
        json={
            "name": "Ravi",
            "relationship_label": "Brother",
            "phone_number": "7483728614",
            "is_primary": True,
        },
    )
    assert ec.status_code == 201

    unconfirmed = client.post(
        "/api/emergency/dispatch",
        headers=headers,
        json={"message": "I need help.", "language": "en", "user_confirmed": False},
    )
    assert unconfirmed.status_code == 400

    confirmed = client.post(
        "/api/emergency/dispatch",
        headers=headers,
        json={
            "message": "I need help.",
            "language": "kn",
            "user_confirmed": True,
            "default_country_code": "91",
        },
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["spoken_message"] == "ನನಗೆ ಸಹಾಯ ಬೇಕು."
    assert confirmed.json()["tel_uri"] == "tel:7483728614"
    assert confirmed.json()["whatsapp_uri"].startswith("https://wa.me/917483728614?text=")
