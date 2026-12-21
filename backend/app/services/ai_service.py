import hashlib
import json
import uuid
import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.redis import get_redis
from app.db.models.ai_chat_log import AiChatLog


def _fallback_response(mode: str, prompt: str) -> str:
    if mode == "slot_suggest":
        return (
            "Suggested open slots (UTC): Tomorrow 10:00-11:00, 14:30-15:30, "
            "and Day +2 11:00-12:00. Avoid back-to-back bookings if travel buffer is needed."
        )
    if mode == "quote_draft":
        return (
            f"Draft Quote Line Items for '{prompt[:120]}':\n"
            "1. Initial Consultation & Diagnostics — 1 x $95.00\n"
            "2. Core Service Execution — 1 x $240.00\n"
            "3. Follow-up Quality Check — 1 x $45.00"
        )
    if mode == "reply_draft":
        return (
            "Hi there, thanks for reaching out! We have availability this week and can "
            "prepare an itemized quote right after confirming your preferred time slot."
        )
    return f"AI Co-pilot summary for request: {prompt[:240]}"


async def generate_ai_response(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    user_id: uuid.UUID,
    mode: str,
    prompt: str,
    context: dict | None = None,
) -> tuple[AiChatLog, bool]:
    cache_key = f"ai:{tenant_id}:{mode}:{hashlib.sha256(prompt.encode()).hexdigest()[:16]}"
    cached = False
    reply_text: str | None = None

    try:
        redis = await get_redis()
        cached_val = await redis.get(cache_key)
        if cached_val:
            reply_text = cached_val
            cached = True
    except Exception:
        redis = None

    if reply_text is None:
        if settings.AI_API_KEY:
            system_msg = (
                "You are ServiceFlow AI Assistant. Be concise, practical, and scoped "
                f"to mode='{mode}'."
            )
            payload = {
                "model": settings.AI_MODEL,
                "messages": [
                    {"role": "system", "content": system_msg},
                    {
                        "role": "user",
                        "content": json.dumps({"prompt": prompt, "context": context or {}}),
                    },
                ],
                "temperature": 0.3,
            }
            try:
                async with httpx.AsyncClient(timeout=20.0) as client:
                    resp = await client.post(
                        f"{settings.AI_BASE_URL.rstrip('/')}/chat/completions",
                        headers={"Authorization": f"Bearer {settings.AI_API_KEY}"},
                        json=payload,
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    reply_text = data["choices"][0]["message"]["content"].strip()
            except Exception:
                reply_text = _fallback_response(mode, prompt)
        else:
            reply_text = _fallback_response(mode, prompt)

        try:
            if redis is not None:
                await redis.setex(cache_key, 300, reply_text)
        except Exception:
            pass

    log = AiChatLog(
        tenant_id=tenant_id,
        user_id=user_id,
        mode=mode,
        prompt=prompt,
        response=reply_text,
    )
    db.add(log)
    await db.commit()
    await db.refresh(log)
    return log, cached