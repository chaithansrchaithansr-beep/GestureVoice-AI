from __future__ import annotations

from typing import Optional


DAILY_GESTURE_CATALOG = [
    {
        "name": "Water Request",
        "category": "food",
        "message": "I need water.",
        "gesture_tip": "Hold an open C-shape hand near shoulder height and tilt gently toward yourself.",
    },
    {
        "name": "Need Help",
        "category": "health",
        "message": "I need help.",
        "gesture_tip": "Raise an open palm steadily above chest height and hold for 1 second.",
    },
    {
        "name": "Hungry",
        "category": "food",
        "message": "I am hungry.",
        "gesture_tip": "Touch fingers together and move hand softly toward your chest twice.",
    },
    {
        "name": "Call Family",
        "category": "family",
        "message": "Please call my family.",
        "gesture_tip": "Extend thumb and pinky (phone sign) near ear or cheek level.",
    },
    {
        "name": "Doctor Alert",
        "category": "health",
        "message": "I need a doctor.",
        "gesture_tip": "Cross index and middle fingers or tap wrist twice clearly in frame.",
    },
    {
        "name": "Thank You",
        "category": "emotions",
        "message": "Thank you.",
        "gesture_tip": "Start with flat palm near chin and sweep outward smoothly.",
    },
    {
        "name": "Travel / Stop",
        "category": "travel",
        "message": "Please stop here.",
        "gesture_tip": "Present a flat upright palm facing forward toward the camera.",
    },
]

RECORDING_TIPS = [
    "Record 3 to 5 samples per gesture under slightly different distances and hand angles.",
    "Keep your hand well-lit and avoid harsh backlighting directly behind you.",
    "For movement gestures, start from a relaxed neutral pose and complete the motion smoothly.",
    "Use distinct hand shapes between gestures (e.g., open palm vs two-finger vs fist) to maximize confidence.",
]

QUICK_PHRASES = [
    "I need help.",
    "I need water.",
    "I am hungry.",
    "I am thirsty.",
    "I am feeling uncomfortable.",
    "Please call my family.",
    "I need a doctor.",
    "Thank you.",
    "Yes.",
    "No.",
]


def generate_assistant_reply(prompt: str, context_category: Optional[str] = None) -> dict:
    lower = prompt.lower()
    filtered = DAILY_GESTURE_CATALOG
    if context_category and context_category != "all":
        cat_matches = [g for g in DAILY_GESTURE_CATALOG if g["category"] == context_category]
        if cat_matches:
            filtered = cat_matches

    if any(word in lower for word in ("accuracy", "improve", "record", "train", "confidence", "recogni")):
        reply = (
            "To boost gesture recognition accuracy, record 4–5 training samples with varied camera distances, "
            "slight wrist angles, and consistent start/end pauses. You can also adjust each gesture's "
            "confidence threshold in its settings or add corrective samples via Retrain."
        )
    elif any(word in lower for word in ("language", "voice", "kannada", "hindi", "speak", "tts", "translat")):
        reply = (
            "GESTUREVOICE AI supports 17 languages including English, Kannada, Hindi, Telugu, Tamil, Malayalam, "
            "Marathi, Bengali, Gujarati, Punjabi, Urdu, Spanish, French, German, Arabic, Japanese, and Chinese. "
            "Open Settings → Voice Profiles to set regional voices, speed, and volume, or test a voice directly in Step 6 of Gesture Training."
        )
    elif any(word in lower for word in ("emergency", "sos", "doctor", "urgent")):
        reply = (
            "You can mark any custom gesture as an Emergency SOS gesture during creation or editing, and add trusted "
            "emergency contacts in the Emergency Assistance screen. Outbound alerts or location sharing always require your explicit confirmation."
        )
    elif any(word in lower for word in ("food", "water", "hungry", "thirsty", "family", "health", "travel")):
        for cat in ("food", "health", "family", "travel", "emotions"):
            if cat in lower:
                filtered = [g for g in DAILY_GESTURE_CATALOG if g["category"] == cat]
                break
        reply = (
            f"Here are recommended communication gestures you can create right away, along with tips for crisp landmark capture."
        )
    else:
        reply = (
            "I'm your GESTUREVOICE Communication Assistant. I can suggest daily gestures, help craft clear spoken messages, "
            "guide your camera recording setup, and recommend language/voice configurations."
        )

    return {
        "reply": reply,
        "suggested_gestures": filtered[:4],
        "recording_tips": RECORDING_TIPS,
        "quick_phrases": QUICK_PHRASES[:6],
    }
