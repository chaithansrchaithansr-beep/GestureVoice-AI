from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class EmergencyContactCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    relationship_label: str = Field(default="Family", max_length=60)
    phone_number: str = Field(min_length=5, max_length=40)
    email: Optional[EmailStr] = None
    is_primary: bool = False
    notes: Optional[str] = Field(default=None, max_length=300)


class EmergencyContactUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    relationship_label: Optional[str] = Field(default=None, max_length=60)
    phone_number: Optional[str] = Field(default=None, min_length=5, max_length=40)
    email: Optional[EmailStr] = None
    is_primary: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=300)


class EmergencyContactOut(BaseModel):
    id: int
    name: str
    relationship_label: str
    phone_number: str
    email: Optional[EmailStr] = None
    is_primary: bool
    notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class EmergencyDispatchRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    language: str = Field(default="en", max_length=20)
    user_confirmed: bool
    include_location: bool = False
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    contact_id: Optional[int] = None
    default_country_code: str = Field(default="91", max_length=6)
    medical_note: Optional[str] = Field(default=None, max_length=300)
