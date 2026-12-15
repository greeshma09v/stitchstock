import os
import tempfile
from pathlib import Path

# Configure settings before the app is imported. Tests never touch the real database.
_DB_DIR = tempfile.mkdtemp(prefix="stitchstock-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_DB_DIR, 'test.db').as_posix()}"
os.environ["JWT_SECRET"] = "test-secret-" + "x" * 40
os.environ["MCP_API_KEY"] = "test-mcp-key-" + "y" * 24
os.environ["INITIAL_OWNER_USERNAME"] = "owner"
os.environ["INITIAL_OWNER_PASSWORD"] = "owner-pass-123"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.db.base import Base  # noqa: E402
from app.db.database import SessionLocal, engine  # noqa: E402
import app.models  # noqa: E402,F401
from app.models.category import Category  # noqa: E402
from app.models.unit import Unit  # noqa: E402


@pytest.fixture(scope="session")
def _app_client():
    from app.main import app

    Base.metadata.create_all(engine)
    # The MCP session manager can only start once per process, so share one client.
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def client(_app_client):
    from app.main import _bootstrap_owner

    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    db.add(Category(name="Cotton Fabrics", is_active=True))
    db.add(Unit(name="Meter", abbreviation="m", unit_type="length", is_active=True))
    db.commit()
    db.close()
    _bootstrap_owner()
    return _app_client


def login(client, username, password):
    res = client.post("/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.fixture()
def owner_headers(client):
    return login(client, "owner", "owner-pass-123")


@pytest.fixture()
def staff_headers(client, owner_headers):
    res = client.post(
        "/users/",
        json={"username": "Priya", "full_name": "Priya S", "password": "staff-pass-123", "role": "staff"},
        headers=owner_headers,
    )
    assert res.status_code == 201, res.text
    return login(client, "priya", "staff-pass-123")


@pytest.fixture()
def product(client, owner_headers):
    res = client.post(
        "/products/",
        json={
            "name": "Cotton Poplin",
            "category_id": 1,
            "base_unit_id": 1,
            "initial_stock": 10,
            "min_stock_level": 2,
        },
        headers=owner_headers,
    )
    assert res.status_code == 201, res.text
    return res.json()
