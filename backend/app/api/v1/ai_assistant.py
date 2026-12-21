import uuid
from typing import Annotated
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_active_tenant_id, get_current_user, require_roles
from app.db.models.ai_chat_log import AiChatLog
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.ai import AiAssistantRequest, AiAssistantResponse
from app.services.ai_service import generate_ai_response

router = APIRouter(prefix="/ai", tags=["ai-assistant"])


@router.post(
    "/assist",
    response_model=AiAssistantResponse,
    dependencies=[Depends(require_roles("admin", "staff"))],
)
async def assist(
    payload: AiAssistantRequest,
    current_user: Annotated[User, Depends(get_current_user)],
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> AiAssistantResponse:
    log, cached = await generate_ai_response(
        db=db,
        tenant_id=tenant_id,
        user_id=current_user.id,
        mode=payload.mode,
        prompt=payload.prompt,
        context=payload.context,
    )
    return AiAssistantResponse(
        id=log.id,
        tenant_id=log.tenant_id,
        mode=log.mode,
        response=log.response,
        cached=cached,
        created_at=log.created_at,
    )


@router.get("/logs", response_model=list[AiAssistantResponse])
async def list_ai_logs(
    tenant_id: Annotated[uuid.UUID, Depends(get_active_tenant_id)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> list[AiAssistantResponse]:
    result = await db.execute(
        select(AiChatLog)
        .where(AiChatLog.tenant_id == tenant_id)
        .order_by(AiChatLog.created_at.desc())
        .limit(25)
    )
    logs = result.scalars().all()
    return [
        AiAssistantResponse(
            id=item.id,
            tenant_id=item.tenant_id,
            mode=item.mode,
            response=item.response,
            cached=False,
            created_at=item.created_at,
        )
        for item in logs
    ]