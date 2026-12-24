"""
In-memory room + connection management for TalkTranslate.

A Room holds up to two members (Person A and Person B), each with their own
live WebSocket and chosen language. State is process-local, which is fine for
a single Render web service instance; for horizontal scaling this would move
to Redis pub/sub, but the interface below is written so that swap is
localized to this one file.
"""

from typing import Dict, Optional

from fastapi import WebSocket

from app.logger import logger


class Room:
    def __init__(self, room_id: str):
        self.room_id = room_id
        self.members: Dict[str, dict] = {}  # person -> {"ws": WebSocket, "language": str}

    def add_member(self, person: str, ws: WebSocket, language: str) -> None:
        self.members[person] = {"ws": ws, "language": language}

    def remove_member(self, person: str) -> None:
        self.members.pop(person, None)

    def get_other(self, person: str) -> Optional[dict]:
        for other_person, data in self.members.items():
            if other_person != person:
                return data
        return None

    def is_empty(self) -> bool:
        return len(self.members) == 0

    def count(self) -> int:
        return len(self.members)


class ConnectionManager:
    def __init__(self):
        self.rooms: Dict[str, Room] = {}

    def get_or_create_room(self, room_id: str) -> Room:
        if room_id not in self.rooms:
            self.rooms[room_id] = Room(room_id)
            logger.info("Room created: %s", room_id)
        return self.rooms[room_id]

    def join_room(self, room_id: str, person: str, ws: WebSocket, language: str) -> Room:
        room = self.get_or_create_room(room_id)
        room.add_member(person, ws, language)
        logger.info(
            "Person %s joined room %s (lang=%s). Members now: %d",
            person, room_id, language, room.count(),
        )
        return room

    def leave_room(self, room_id: str, person: str) -> None:
        room = self.rooms.get(room_id)
        if not room:
            return
        room.remove_member(person)
        logger.info("Person %s left room %s. Members now: %d", person, room_id, room.count())
        if room.is_empty():
            del self.rooms[room_id]
            logger.info("Room deleted (empty): %s", room_id)

    async def broadcast_status(self, room: Room, message: str) -> None:
        for person, data in list(room.members.items()):
            try:
                await data["ws"].send_json({
                    "type": "status",
                    "message": message,
                    "connected_users": room.count(),
                    "room_id": room.room_id,
                })
            except Exception as exc:  # noqa: BLE001
                logger.error("Failed to send status to Person %s: %s", person, exc)

    def active_room_count(self) -> int:
        return len(self.rooms)


manager = ConnectionManager()
