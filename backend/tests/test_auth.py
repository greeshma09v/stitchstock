import asyncio

from app.mcp.auth import MCPApiKeyMiddleware
from tests.conftest import login

MCP_KEY = "test-mcp-key-" + "y" * 24


def test_public_endpoints_need_no_login(client):
    assert client.get("/health").status_code == 200


def test_api_requires_login(client):
    for path in ["/products/", "/inventory/", "/suppliers/", "/categories/", "/units/", "/users/"]:
        res = client.get(path)
        assert res.status_code == 401, path
        assert res.headers.get("www-authenticate") == "Bearer"


def test_garbage_token_rejected(client):
    res = client.get("/products/", headers={"Authorization": "Bearer not-a-token"})
    assert res.status_code == 401


def test_wrong_password_rejected(client):
    res = client.post("/auth/login", json={"username": "owner", "password": "nope"})
    assert res.status_code == 401
    res = client.post("/auth/login", json={"username": "ghost", "password": "nope"})
    assert res.status_code == 401


def test_initial_owner_created_and_me(client, owner_headers):
    me = client.get("/auth/me", headers=owner_headers).json()
    assert me["username"] == "owner"
    assert me["role"] == "owner"


def test_staff_permissions(client, staff_headers, product):
    variant_id = product["variants"][0]["id"]

    assert client.get("/products/", headers=staff_headers).status_code == 200
    assert client.get("/inventory/", headers=staff_headers).status_code == 200

    res = client.post(
        "/inventory/stock-out",
        json={"variant_id": variant_id, "quantity": 3},
        headers=staff_headers,
    )
    assert res.status_code == 200, res.text
    assert res.json()["quantity_on_hand"] == "7.000"

    owner_only = [
        ("post", "/products/", {"name": "X", "category_id": 1, "base_unit_id": 1}),
        ("delete", f"/products/{product['id']}", None),
        ("post", "/inventory/adjust", {"variant_id": variant_id, "new_quantity": 100}),
        ("put", f"/inventory/{variant_id}/threshold", {"min_stock_level": 1}),
        ("post", "/suppliers/", {"name": "S"}),
        ("post", "/categories/", {"name": "C"}),
        ("get", "/users/", None),
    ]
    for method, path, body in owner_only:
        kwargs = {"headers": staff_headers}
        if body is not None:
            kwargs["json"] = body
        res = getattr(client, method)(path, **kwargs)
        assert res.status_code == 403, (method, path, res.text)


def test_transactions_record_who(client, owner_headers, staff_headers, product):
    variant_id = product["variants"][0]["id"]
    client.post("/inventory/stock-in", json={"variant_id": variant_id, "quantity": 5}, headers=staff_headers)
    txs = client.get("/inventory/transactions", headers=owner_headers).json()
    assert txs[0]["created_by_name"] == "Priya S"


def test_password_change_invalidates_old_token(client, staff_headers):
    res = client.post(
        "/auth/change-password",
        json={"current_password": "staff-pass-123", "new_password": "new-pass-456"},
        headers=staff_headers,
    )
    assert res.status_code == 200, res.text
    new_headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    assert client.get("/auth/me", headers=staff_headers).status_code == 401
    assert client.get("/auth/me", headers=new_headers).status_code == 200
    login(client, "priya", "new-pass-456")


def test_deactivated_user_locked_out(client, owner_headers, staff_headers):
    users = client.get("/users/", headers=owner_headers).json()
    staff_id = next(u["id"] for u in users if u["username"] == "priya")
    res = client.put(f"/users/{staff_id}", json={"is_active": False}, headers=owner_headers)
    assert res.status_code == 200
    assert client.get("/auth/me", headers=staff_headers).status_code == 401
    res = client.post("/auth/login", json={"username": "priya", "password": "staff-pass-123"})
    assert res.status_code == 401


def test_cannot_remove_last_owner(client, owner_headers):
    me = client.get("/auth/me", headers=owner_headers).json()
    res = client.put(f"/users/{me['id']}", json={"role": "staff"}, headers=owner_headers)
    assert res.status_code == 400
    res = client.put(f"/users/{me['id']}", json={"is_active": False}, headers=owner_headers)
    assert res.status_code == 400


def test_duplicate_username_rejected(client, owner_headers):
    body = {"username": "dup", "password": "password-123"}
    assert client.post("/users/", json=body, headers=owner_headers).status_code == 201
    assert client.post("/users/", json=body, headers=owner_headers).status_code == 409


def test_mcp_requires_key(client):
    assert client.post("/mcp", json={}).status_code == 401
    assert client.post("/mcp?key=wrong", json={}).status_code == 401
    ok_header = client.post("/mcp", json={}, headers={"Authorization": f"Bearer {MCP_KEY}"})
    assert ok_header.status_code != 401
    ok_query = client.post(f"/mcp?key={MCP_KEY}", json={})
    assert ok_query.status_code != 401


def test_mcp_disabled_without_key():
    sent = []

    async def inner(scope, receive, send):
        raise AssertionError("should not be reached")

    async def send(message):
        sent.append(message)

    middleware = MCPApiKeyMiddleware(inner, api_key=None)
    scope = {"type": "http", "path": "/mcp", "method": "POST", "headers": [], "query_string": b""}
    asyncio.run(middleware(scope, None, send))
    assert sent[0]["status"] == 503


def test_cli_password_reset_keeps_name_and_role(client, staff_headers, monkeypatch):
    import sys

    from app.db import create_owner
    from app.db.database import SessionLocal
    from app.models.user import User

    monkeypatch.setattr(sys, "argv", ["create_owner", "priya"])
    monkeypatch.setattr(create_owner.getpass, "getpass", lambda prompt="": "reset-pass-789")
    assert create_owner.main() == 0

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.username == "priya").one()
        assert user.role == "staff"
        assert user.full_name == "Priya S"
    finally:
        db.close()
    login(client, "priya", "reset-pass-789")
