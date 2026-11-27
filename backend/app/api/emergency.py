import re
from typing import List
from urllib.parse import quote
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.database.session import get_db
from app.models.entities import CommunicationHistory, EmergencyContact, User
from app.schemas.emergency import (
    EmergencyContactCreate,
    EmergencyContactOut,
    EmergencyContactUpdate,
    EmergencyDispatchRequest,
)
from app.services.translation_service import translate_text

router = APIRouter(prefix="/emergency", tags=["Emergency Assistance"])


def normalize_whatsapp_digits(phone: str, default_country_code: str = "91") -> str:
    """Convert a phone number into clean digits for https://wa.me/<digits>."""
    raw = phone.strip()
    digits = re.sub(r"\D", "", raw)
    if digits.startswith("00"):
        digits = digits[2:]
    elif digits.startswith("0") and len(digits) == 11:
        digits = f"{default_country_code}{digits[1:]}"
    elif len(digits) == 10 and not raw.startswith("+"):
        digits = f"{default_country_code}{digits}"
    return digits


@router.get("/contacts", response_model=List[EmergencyContactOut])
def list_emergency_contacts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(EmergencyContact)
        .filter(EmergencyContact.user_id == current_user.id)
        .order_by(EmergencyContact.is_primary.desc(), EmergencyContact.created_at.asc())
        .all()
    )
    return [EmergencyContactOut.model_validate(r) for r in rows]


@router.post("/contacts", response_model=EmergencyContactOut, status_code=status.HTTP_201_CREATED)
def add_emergency_contact(
    payload: EmergencyContactCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_primary:
        db.query(EmergencyContact).filter(EmergencyContact.user_id == current_user.id).update(
            {"is_primary": False}
        )
    contact = EmergencyContact(
        user_id=current_user.id,
        name=payload.name.strip(),
        relationship_label=payload.relationship_label.strip(),
        phone_number=payload.phone_number.strip(),
        email=payload.email,
        is_primary=payload.is_primary,
        notes=payload.notes,
    )
    db.add(contact)
    db.commit()
    db.refresh(contact)
    return EmergencyContactOut.model_validate(contact)


@router.put("/contacts/{contact_id}", response_model=EmergencyContactOut)
def update_emergency_contact(
    contact_id: int,
    payload: EmergencyContactUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contact = (
        db.query(EmergencyContact)
        .filter(EmergencyContact.id == contact_id, EmergencyContact.user_id == current_user.id)
        .first()
    )
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency contact not found.")
    if payload.is_primary:
        db.query(EmergencyContact).filter(EmergencyContact.user_id == current_user.id).update(
            {"is_primary": False}
        )
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(contact, k, v)
    db.commit()
    db.refresh(contact)
    return EmergencyContactOut.model_validate(contact)


@router.delete("/contacts/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_emergency_contact(
    contact_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contact = (
        db.query(EmergencyContact)
        .filter(EmergencyContact.id == contact_id, EmergencyContact.user_id == current_user.id)
        .first()
    )
    if not contact:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Emergency contact not found.")
    db.delete(contact)
    db.commit()
    return None


@router.post("/dispatch")
def dispatch_emergency_sos(
    payload: EmergencyDispatchRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Never automatically contact anyone without clear user consent and confirmation!
    if not payload.user_confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user confirmation is required before preparing an emergency SOS alert.",
        )

    tr = translate_text(
        db=db,
        text=payload.message,
        target_language=payload.language,
        source_language="en",
        offline_only=bool(current_user.settings and current_user.settings.offline_mode),
    )

    target_contact = None
    if payload.contact_id:
        target_contact = (
            db.query(EmergencyContact)
            .filter(EmergencyContact.id == payload.contact_id, EmergencyContact.user_id == current_user.id)
            .first()
        )
    elif current_user.emergency_contacts:
        target_contact = next(
            (c for c in current_user.emergency_contacts if c.is_primary),
            current_user.emergency_contacts[0],
        )

    location_str = None
    if payload.include_location and payload.latitude is not None and payload.longitude is not None:
        location_str = f"https://maps.google.com/?q={payload.latitude:.6f},{payload.longitude:.6f}"

    lines = [
        f"🚨 EMERGENCY SOS from {current_user.full_name}",
        f"Message: {payload.message}",
    ]
    if tr["translated_text"] and tr["translated_text"] != payload.message:
        lines.append(f"Translated: {tr['translated_text']}")
    if payload.medical_note:
        lines.append(f"Medical Note: {payload.medical_note.strip()}")
    if location_str:
        lines.append(f"Live Location: {location_str}")
    lines.append("Sent via GESTUREVOICE AI")

    whatsapp_text = "\n".join(lines)
    whatsapp_uri = None
    if target_contact:
        wa_digits = normalize_whatsapp_digits(target_contact.phone_number, payload.default_country_code)
        if wa_digits:
            whatsapp_uri = f"https://wa.me/{wa_digits}?text={quote(whatsapp_text)}"

    db.add(
        CommunicationHistory(
            user_id=current_user.id,
            mode="emergency",
            recognized_gesture_name="Emergency SOS",
            original_message=payload.message,
            translated_message=tr["translated_text"],
            language=payload.language,
            confidence=1.0,
            was_spoken=True,
        )
    )
    db.commit()

    return {
        "confirmed": True,
        "spoken_message": tr["translated_text"],
        "original_message": payload.message,
        "language": payload.language,
        "contact": EmergencyContactOut.model_validate(target_contact) if target_contact else None,
        "location_url": location_str,
        "tel_uri": f"tel:{target_contact.phone_number}" if target_contact else None,
        "whatsapp_uri": whatsapp_uri,
        "whatsapp_text": whatsapp_text,
        "sms_body": f"EMERGENCY SOS from {current_user.full_name}: {payload.message}"
        + (f" Location: {location_str}" if location_str else ""),
    }
