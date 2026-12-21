import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_cross_tenant_header_rejected(client: AsyncClient, seeded_tenants: dict):
    headers = {
        "Authorization": f"Bearer {seeded_tenants['token_admin_a']}",
        "X-Tenant-ID": str(seeded_tenants["tenant_b"].id),
    }
    res = await client.get("/api/v1/invoices", headers=headers)
    assert res.status_code == 403
    assert "Cross-tenant" in res.json()["detail"]


@pytest.mark.asyncio
async def test_invoices_scoped_to_tenant(client: AsyncClient, seeded_tenants: dict):
    headers_a = {"Authorization": f"Bearer {seeded_tenants['token_admin_a']}"}
    res_a = await client.get("/api/v1/invoices", headers=headers_a)
    assert res_a.status_code == 200
    assert all(
        inv["tenant_id"] == str(seeded_tenants["tenant_a"].id) for inv in res_a.json()
    )

    headers_b = {"Authorization": f"Bearer {seeded_tenants['token_admin_b']}"}
    res_b = await client.get("/api/v1/invoices", headers=headers_b)
    assert res_b.status_code == 200
    assert len(res_b.json()) == 1
    assert res_b.json()[0]["invoice_number"] == "MTR-INV-9001"