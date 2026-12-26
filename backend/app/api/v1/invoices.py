import uuid
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tenant_id, get_current_user, require_roles
from app.db.models.invoice import Invoice
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.invoice import InvoiceCreate, InvoiceResponse, InvoiceStatusUpdate
from app.services.email_service import queue_email

router = APIRouter(prefix="/invoices", tags=["invoices"])

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "draft": {"sent", "void", "cancelled"},
    "sent": {"paid", "void", "cancelled"},
    "paid": {"void"},
    "void": set(),
    "cancelled": set(),
}


@router.get("", response_model=list[InvoiceResponse])
async def list_invoices(
    current_user: Annotated[User, Depends(get_current_user)],
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Invoice]:
    query = select(Invoice).where(Invoice.tenant_id == tenant_id)
    if current_user.role == "customer":
        query = query.where(Invoice.customer_id == current_user.id)
    result = await db.execute(query.order_by(Invoice.issued_at.desc(), Invoice.id.desc()))
    return list(result.scalars().all())


@router.post(
    "",
    response_model=InvoiceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def create_invoice(
    payload: InvoiceCreate,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Invoice:
    customer = (
        await db.execute(
            select(User).where(User.id == payload.customer_id, User.tenant_id == tenant_id)
        )
    ).scalar_one_or_none()
    if not customer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Customer not found in active workspace",
        )

    subtotal = round(sum(item.quantity * item.unit_price for item in payload.items), 2)
    total = round(subtotal * (1 + payload.tax_rate / 100.0), 2)
    prefix = "QT" if payload.doc_type == "quote" else "INV"
    invoice_number = f"{prefix}-{uuid.uuid4().hex[:8].upper()}"

    invoice = Invoice(
        tenant_id=tenant_id,
        customer_id=payload.customer_id,
        invoice_number=invoice_number,
        doc_type=payload.doc_type,
        status="draft",
        items=[item.model_dump() for item in payload.items],
        subtotal=subtotal,
        tax_rate=payload.tax_rate,
        total=total,
        due_at=payload.due_at,
    )
    db.add(invoice)
    await db.flush()

    try:
        await queue_email(
            db=db,
            tenant_id=tenant_id,
            recipient_email=customer.email,
            subject=f"New {payload.doc_type.title()}: {invoice_number}",
            body_preview=f"Total amount: {total:.2f}",
        )
    except Exception as exc:
        print(f"[WARN] queue_email failed: {exc}")

    await db.commit()
    await db.refresh(invoice)
    return invoice


@router.patch(
    "/{invoice_id}/status",
    response_model=InvoiceResponse,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def update_invoice_status(
    invoice_id: uuid.UUID,
    payload: InvoiceStatusUpdate,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Invoice:
    invoice = (
        await db.execute(
            select(Invoice).where(Invoice.id == invoice_id, Invoice.tenant_id == tenant_id)
        )
    ).scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    next_status = payload.status.lower()
    if next_status != invoice.status:
        allowed = ALLOWED_STATUS_TRANSITIONS.get(invoice.status, set())
        if next_status not in allowed:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Cannot transition invoice from '{invoice.status}' to '{next_status}'",
            )
        invoice.status = next_status
        await db.commit()
        await db.refresh(invoice)

    return invoice


@router.delete(
    "/{invoice_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def delete_draft_invoice(
    invoice_id: uuid.UUID,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    invoice = (
        await db.execute(
            select(Invoice).where(Invoice.id == invoice_id, Invoice.tenant_id == tenant_id)
        )
    ).scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invoice not found")

    if invoice.status != "draft":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only draft quotes/invoices can be deleted; void or cancel issued records instead.",
        )

    await db.delete(invoice)
    await db.commit()