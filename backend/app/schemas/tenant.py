import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class TenantBase(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=80)
    code: str = Field(min_length=2, max_length=20)
    industry: str = Field(default="General Services", max_length=80)


class TenantResponse(TenantBase):
    id: uuid.UUID
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}