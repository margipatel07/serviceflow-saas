import uuid
from datetime import datetime, timedelta, timezone
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.api.deps import get_db
from app.core.security import create_access_token, get_password_hash
from app.db.base import Base
from app.db.models.invoice import Invoice
from app.db.models.service import Service
from app.db.models.tenant import Tenant
from app.db.models.user import User
from app.main import app

TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"


@pytest_asyncio.fixture
async def db_session() -> AsyncGenerator[AsyncSession, None]:
    engine = create_async_engine(TEST_DATABASE_URL, future=True)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(
        bind=engine, class_=AsyncSession, expire_on_commit=False
    )
    async with SessionLocal() as session:
        yield session

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def seeded_tenants(db_session: AsyncSession) -> dict:
    pw_hash = get_password_hash("ServiceFlow@2026")
    now = datetime.now(timezone.utc)

    tenant_a = Tenant(
        id=uuid.uuid4(),
        name="Apex Wellness Studio",
        slug="apex-wellness-studio",
        code="APX",
        industry="Wellness",
    )
    tenant_b = Tenant(
        id=uuid.uuid4(),
        name="Metro Auto Care",
        slug="metro-auto-care",
        code="MTR",
        industry="Automotive",
    )
    db_session.add_all([tenant_a, tenant_b])
    await db_session.flush()

    admin_a = User(
        id=uuid.uuid4(),
        tenant_id=tenant_a.id,
        full_name="Apex Admin",
        email="admin@apex.test",
        hashed_password=pw_hash,
        role="admin",
    )
    customer_a = User(
        id=uuid.uuid4(),
        tenant_id=tenant_a.id,
        full_name="Apex Customer",
        email="customer@apex.test",
        hashed_password=pw_hash,
        role="customer",
    )
    admin_b = User(
        id=uuid.uuid4(),
        tenant_id=tenant_b.id,
        full_name="Metro Admin",
        email="admin@metro.test",
        hashed_password=pw_hash,
        role="admin",
    )
    db_session.add_all([admin_a, customer_a, admin_b])
    await db_session.flush()

    svc_a = Service(
        id=uuid.uuid4(),
        tenant_id=tenant_a.id,
        name="Physio Session",
        duration_minutes=60,
        price=120.0,
    )
    inv_b = Invoice(
        id=uuid.uuid4(),
        tenant_id=tenant_b.id,
        customer_id=admin_b.id,
        invoice_number="MTR-INV-9001",
        doc_type="invoice",
        status="sent",
        items=[{"description": "Brake Service", "quantity": 1, "unit_price": 300.0}],
        subtotal=300.0,
        tax_rate=10.0,
        total=330.0,
        issued_at=now,
        due_at=now + timedelta(days=7),
    )
    db_session.add_all([svc_a, inv_b])
    await db_session.commit()

    return {
        "tenant_a": tenant_a,
        "tenant_b": tenant_b,
        "admin_a": admin_a,
        "customer_a": customer_a,
        "admin_b": admin_b,
        "service_a": svc_a,
        "invoice_b": inv_b,
        "token_admin_a": create_access_token(str(admin_a.id), str(tenant_a.id), "admin"),
        "token_customer_a": create_access_token(str(customer_a.id), str(tenant_a.id), "customer"),
        "token_admin_b": create_access_token(str(admin_b.id), str(tenant_b.id), "admin"),
    }


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    async def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac
    app.dependency_overrides.clear()