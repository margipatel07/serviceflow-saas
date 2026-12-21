import uuid
from pydantic import BaseModel, EmailStr, Field


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    tenant_slug: str | None = None


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    tenant_slug: str = Field(default="apex-wellness-studio", min_length=2, max_length=80)
    role: str = Field(default="customer", pattern="^(admin|staff|customer)$")


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    tenant_id: uuid.UUID
    tenant_slug: str
    role: str
    user_id: uuid.UUID
    full_name: str


class TenantSwitchRequest(BaseModel):
    tenant_id: uuid.UUID