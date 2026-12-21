import uuid
from datetime import datetime
from pydantic import BaseModel, Field


class InvoiceLineItem(BaseModel):
    description: str = Field(min_length=1, max_length=200)
    quantity: float = Field(gt=0)
    unit_price: float = Field(ge=0)


class InvoiceCreate(BaseModel):
    customer_id: uuid.UUID
    doc_type: str = Field(default="invoice", pattern="^(quote|invoice)$")
    items: list[InvoiceLineItem] = Field(min_length=1)
    tax_rate: float = Field(default=0.0, ge=0, le=100)
    due_at: datetime | None = None


class InvoiceStatusUpdate(BaseModel):
    status: str = Field(pattern="^(draft|sent|paid|void)$")


class InvoiceResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    customer_id: uuid.UUID
    invoice_number: str
    doc_type: str
    status: str
    items: list[dict]
    subtotal: float
    tax_rate: float
    total: float
    issued_at: datetime
    due_at: datetime | None

    model_config = {"from_attributes": True}