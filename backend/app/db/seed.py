import asyncio
from datetime import datetime, timedelta, timezone
from sqlalchemy import select

from app.core.security import get_password_hash
from app.db.models.appointment import Appointment
from app.db.models.invoice import Invoice
from app.db.models.service import Service
from app.db.models.tenant import Tenant
from app.db.models.user import User
from app.db.session import AsyncSessionLocal


async def seed_data() -> None:
    async with AsyncSessionLocal() as db:
        tenants_spec = [
            {
                "name": "Apex Wellness Studio",
                "slug": "apex-wellness-studio",
                "code": "APX",
                "industry": "Health & Wellness",
                "admin_email": "admin@apexwellness.io",
                "staff_email": "staff@apexwellness.io",
                "customer_email": "client@apexwellness.io",
            },
            {
                "name": "Metro Auto Care",
                "slug": "metro-auto-care",
                "code": "MTR",
                "industry": "Automotive Services",
                "admin_email": "admin@metroautocare.io",
                "staff_email": "staff@metroautocare.io",
                "customer_email": "client@metroautocare.io",
            },
        ]

        password_hash = get_password_hash("ServiceFlow@2026")
        now = datetime.now(timezone.utc)

        for spec in tenants_spec:
            existing = (
                await db.execute(select(Tenant).where(Tenant.slug == spec["slug"]))
            ).scalar_one_or_none()
            if existing:
                continue

            tenant = Tenant(
                name=spec["name"],
                slug=spec["slug"],
                code=spec["code"],
                industry=spec["industry"],
            )
            db.add(tenant)
            await db.flush()

            admin = User(
                tenant_id=tenant.id,
                full_name=f"{spec['code']} Admin",
                email=spec["admin_email"],
                hashed_password=password_hash,
                role="admin",
            )
            staff = User(
                tenant_id=tenant.id,
                full_name=f"{spec['code']} Specialist",
                email=spec["staff_email"],
                hashed_password=password_hash,
                role="staff",
            )
            customer = User(
                tenant_id=tenant.id,
                full_name=f"{spec['code']} Customer",
                email=spec["customer_email"],
                hashed_password=password_hash,
                role="customer",
            )
            db.add_all([admin, staff, customer])
            await db.flush()

            svc = Service(
                tenant_id=tenant.id,
                name=f"{spec['code']} Signature Session",
                description="Full-service consultation and execution package.",
                duration_minutes=60,
                price=150.00,
            )
            db.add(svc)
            await db.flush()

            appt = Appointment(
                tenant_id=tenant.id,
                customer_id=customer.id,
                staff_id=staff.id,
                service_id=svc.id,
                title=f"{spec['name']} Onboarding",
                starts_at=now + timedelta(days=1),
                ends_at=now + timedelta(days=1, hours=1),
                status="confirmed",
                notes="Seeded appointment",
            )
            db.add(appt)

            inv = Invoice(
                tenant_id=tenant.id,
                customer_id=customer.id,
                invoice_number=f"{spec['code']}-INV-1001",
                doc_type="invoice",
                status="sent",
                items=[{"description": svc.name, "quantity": 1, "unit_price": 150.0}],
                subtotal=150.0,
                tax_rate=18.0,
                total=177.0,
                due_at=now + timedelta(days=14),
            )
            db.add(inv)

        await db.commit()
        print("Seed completed successfully.")


if __name__ == "__main__":
    asyncio.run(seed_data())