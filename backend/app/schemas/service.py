import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class ServiceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    description: str | None = None
    duration_minutes: int = Field(default=60, ge=15, le=480)
    price: float = Field(ge=0)


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=480)
    price: float | None = Field(default=None, ge=0)
    is_active: bool | None = None


class ServiceResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    description: str | None
    duration_minutes: int
    price: float
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}