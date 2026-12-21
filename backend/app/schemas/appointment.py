import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class AppointmentCreate(BaseModel):
    customer_id: uuid.UUID
    staff_id: uuid.UUID | None = None
    service_id: uuid.UUID | None = None
    title: str = Field(min_length=2, max_length=160)
    starts_at: datetime
    ends_at: datetime
    notes: str | None = None


class AppointmentUpdate(BaseModel):
    staff_id: uuid.UUID | None = None
    service_id: uuid.UUID | None = None
    title: str | None = Field(default=None, min_length=2, max_length=160)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    status: str | None = Field(default=None, pattern="^(scheduled|confirmed|completed|cancelled)$")
    notes: str | None = None


class AppointmentResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    customer_id: uuid.UUID
    staff_id: uuid.UUID | None
    service_id: uuid.UUID | None
    title: str
    starts_at: datetime
    ends_at: datetime
    status: str
    notes: str | None
    created_at: datetime

    model_config = {"from_attributes": True}