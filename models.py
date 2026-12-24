"""
Message schemas exchanged over the /ws/{room_id}/{person} WebSocket.

These are used for documentation/validation purposes. The live endpoint
works with plain dicts for flexibility, but every payload shape sent or
received corresponds to one of the models below.
"""

from typing import Literal

from pydantic import BaseModel, Field


# ---- Client -> Server -------------------------------------------------

class JoinMessage(BaseModel):
    type: Literal["join"] = "join"
    person: Literal["A", "B"]
    language: str = Field(..., description="ISO-639-1 code: hi | ml | en")


class SpeechMessage(BaseModel):
    type: Literal["speech"] = "speech"
    text: str
    source_lang: str


class LeaveMessage(BaseModel):
    type: Literal["leave"] = "leave"


# ---- Server -> Client --------------------------------------------------

class TranslationPayload(BaseModel):
    type: Literal["translation"] = "translation"
    person: str
    original_text: str
    original_lang: str
    translated_text: str
    translated_lang: str
    timestamp: str


class StatusPayload(BaseModel):
    type: Literal["status"] = "status"
    message: str
    connected_users: int
    room_id: str


class ErrorPayload(BaseModel):
    type: Literal["error"] = "error"
    message: str
