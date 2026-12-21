import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class AiAssistantRequest(BaseModel):
    mode: str = Field(
        default="general",
        pattern="^(slot_suggest|quote_draft|reply_draft|general)$",
    )
    prompt: str = Field(min_length=3, max_length=4000)
    context: dict | None = None


class AiAssistantResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    mode: str
    response: str
    cached: bool = False
    created_at: datetime

    model_config = {"from_attributes": True}