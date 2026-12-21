import json
from typing import Optional
import uuid
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.redis import get_redis
from app.db.models.email_log import EmailLog


async def queue_email(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    recipient_email: str,
    subject: str,
    body_preview: Optional[str] = None,
) -> EmailLog:
    log = EmailLog(
        tenant_id=tenant_id,
        recipient_email=recipient_email,
        subject=subject,
        body_preview=body_preview,
        status="queued",
    )
    db.add(log)
    await db.flush()

    payload = {
        "email_log_id": str(log.id),
        "tenant_id": str(tenant_id),
        "to": recipient_email,
        "subject": subject,
        "smtp_configured": bool(settings.SMTP_HOST),
    }

    try:
        redis = await get_redis()
        await redis.lpush("serviceflow:email_queue", json.dumps(payload))
        log.status = "sent" if not settings.SMTP_HOST else "queued"
    except Exception as exc:
        log.status = "failed"
        log.error_message = str(exc)

    return log