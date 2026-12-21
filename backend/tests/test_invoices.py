import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_create_quote_and_calculate_tax(client: AsyncClient, seeded_tenants: dict):
    headers = {"Authorization": f"Bearer {seeded_tenants['token_admin_a']}"}
    payload = {
        "customer_id": str(seeded_tenants["customer_a"].id),
        "doc_type": "quote",
        "tax_rate": 18.0,
        "items": [
            {"description": "Assessment", "quantity": 1, "unit_price": 100.0},
            {"description": "Follow-up", "quantity": 2, "unit_price": 50.0},
        ],
    }
    res = await client.post("/api/v1/invoices", json=payload, headers=headers)
    assert res.status_code == 201
    data = res.json()
    assert data["doc_type"] == "quote"
    assert data["invoice_number"].startswith("QT-")
    assert float(data["subtotal"]) == 200.0
    assert float(data["total"]) == 236.0