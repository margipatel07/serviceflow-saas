import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient):
    res = await client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


@pytest.mark.asyncio
async def test_customer_cannot_create_service(client: AsyncClient, seeded_tenants: dict):
    headers = {"Authorization": f"Bearer {seeded_tenants['token_customer_a']}"}
    payload = {
        "name": "Unauthorized Service",
        "duration_minutes": 30,
        "price": 50.0,
    }
    res = await client.post("/api/v1/services", json=payload, headers=headers)
    assert res.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_create_service(client: AsyncClient, seeded_tenants: dict):
    headers = {"Authorization": f"Bearer {seeded_tenants['token_admin_a']}"}
    payload = {
        "name": "Deep Tissue Therapy",
        "duration_minutes": 60,
        "price": 180.0,
    }
    res = await client.post("/api/v1/services", json=payload, headers=headers)
    assert res.status_code == 201
    assert res.json()["name"] == "Deep Tissue Therapy"