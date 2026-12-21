import uuid
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tenant_id, require_roles
from app.db.models.service import Service
from app.db.session import get_db
from app.schemas.service import ServiceCreate, ServiceResponse, ServiceUpdate

router = APIRouter(prefix="/services", tags=["services"])


@router.get("", response_model=list[ServiceResponse])
async def list_services(
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[Service]:
    result = await db.execute(
        select(Service).where(Service.tenant_id == tenant_id).order_by(Service.created_at.desc())
    )
    return list(result.scalars().all())


@router.post(
    "",
    response_model=ServiceResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def create_service(
    payload: ServiceCreate,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Service:
    service = Service(tenant_id=tenant_id, **payload.model_dump())
    db.add(service)
    await db.commit()
    await db.refresh(service)
    return service


@router.patch(
    "/{service_id}",
    response_model=ServiceResponse,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def update_service(
    service_id: uuid.UUID,
    payload: ServiceUpdate,
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> Service:
    service = (
        await db.execute(
            select(Service).where(Service.id == service_id, Service.tenant_id == tenant_id)
        )
    ).scalar_one_or_none()
    if not service:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Service not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(service, field, value)

    await db.commit()
    await db.refresh(service)
    return service