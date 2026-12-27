import uuid
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tenant_id, get_current_user, require_roles
from app.db.models.appointment import Appointment
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.appointment import AppointmentCreate, AppointmentResponse, AppointmentUpdate
from app.services.email_service import queue_email

router = APIRouter(prefix="/appointments", tags=["appointments"])


@router.get("", response_model=list[AppointmentResponse])
async def list_appointments(
    current_user: Annotated[User, Depends(get_current_user)],
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Appointment]:
    query = select(Appointment).where(Appointment.tenant_id == tenant_id)
    if current_user.role == "customer":
        query = query.where(Appointment.customer_id == current_user.id)
    result = await db.execute(query.order_by(Appointment.starts_at.asc()))
    return list(result.scalars().all())


@router.post(
    "",
    response_model=AppointmentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin", "staff", "customer"))],
)
async def create_appointment(
    payload: AppointmentCreate,
    current_user: Annotated[User, Depends(get_current_user)],
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Appointment:
    if payload.ends_at <= payload.starts_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="ends_at must be after starts_at",
        )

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

    appointment = Appointment(tenant_id=tenant_id, **payload.model_dump())
    db.add(appointment)
    await db.flush()

    await queue_email(
        db=db,
        tenant_id=tenant_id,
        recipient_email=customer.email,
        subject=f"Appointment Confirmation: {appointment.title}",
        body_preview=f"Scheduled for {appointment.starts_at.isoformat()}",
    )

    await db.commit()
    await db.refresh(appointment)
    return appointment


@router.patch(
    "/{appointment_id}",
    response_model=AppointmentResponse,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def update_appointment(
    appointment_id: uuid.UUID,
    payload: AppointmentUpdate,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Appointment:
    appointment = (
        await db.execute(
            select(Appointment).where(
                Appointment.id == appointment_id,
                Appointment.tenant_id == tenant_id,
            )
        )
    ).scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(appointment, field, value)

    await db.commit()
    await db.refresh(appointment)
    return appointment
@router.delete(
    "/{appointment_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def delete_appointment(
    appointment_id: uuid.UUID,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    appointment = (
        await db.execute(
            select(Appointment).where(
                Appointment.id == appointment_id,
                Appointment.tenant_id == tenant_id,
            )
        )
    ).scalar_one_or_none()
    if not appointment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Appointment not found")

    await db.delete(appointment)
    await db.commit()
