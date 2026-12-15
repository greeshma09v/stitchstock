# StitchStock MCP Server Setup

StitchStock exposes a Model Context Protocol (MCP) server using the official Python MCP SDK (`mcp`) with **Streamable HTTP** transport at `/mcp`. It reuses the existing PostgreSQL database and shared service layer (`app/services/`), with zero AI API keys or models inside the application.

## 1. Installation

From `backend/`:

```powershell
.\venv\Scripts\activate
pip install -r requirements.txt
```

Ensure `backend/.env` is configured (see `backend/.env.example`):

```env
DATABASE_URL=postgresql+psycopg://username:password@host:5432/stitchstock_db?sslmode=require
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
JWT_SECRET=<long random secret>
MCP_API_KEY=<another long random secret>
MCP_ALLOWED_HOSTS=*
MCP_STATELESS=false
```

## Authentication

The HTTP endpoint at `/mcp` requires `MCP_API_KEY`. If the key is not set, `/mcp` answers `503` and is effectively off.
Clients can send the key in either of two ways:

- Header (preferred): `Authorization: Bearer <MCP_API_KEY>`
- URL (for clients that only accept a URL, such as Claude.ai custom connectors): `https://<host>/mcp?key=<MCP_API_KEY>`

The URL form ends up in server access logs, so rotate the key if those logs are shared. The local `stdio` transport needs no key, because it only runs on your own machine.

Stock movements made through MCP show as **MCP / system** in the dashboard's transaction history.

## 2. Server Startup Commands

### Option A — Combined FastAPI + MCP Server (Recommended)
Runs both the REST API (for the React dashboard) and the Streamable HTTP MCP endpoint (`/mcp`) on port `8000`:

```powershell
cd backend
.\venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000
```

- REST API docs: `http://localhost:8000/docs`
- Health check: `http://localhost:8000/health`
- Local MCP endpoint: `http://localhost:8000/mcp`

### Option B — Standalone MCP Server
Runs only the MCP server on port `8001` (or over `stdio` for local desktop clients):

```powershell
cd backend
.\venv\Scripts\python.exe -m app.mcp.server --transport streamable-http --host 0.0.0.0 --port 8001
# Or stdio mode:
.\venv\Scripts\python.exe -m app.mcp.server --transport stdio
```

## 3. Available MCP Tools

| Tool | Required / Optional Arguments | Description |
| :--- | :--- | :--- |
| `list_products` | `search?`, `category_id?`, `supplier_id?`, `active_only=True`, `limit=100` | List products with category, base unit, supplier, variants, packaging, and stock levels. |
| `create_product` | `name`, `category_id`, `base_unit_id`, `sku?`, `supplier_id?`, `description?`, `initial_stock=0`, `min_stock_level=0` | Create a product with an auto-created trackable default variant and initial stock. |
| `update_product` | `product_id`, `name?`, `sku?`, `description?`, `category_id?`, `base_unit_id?`, `supplier_id?`, `is_active?` | Update an existing product's metadata or active state. |
| `get_inventory` | `search?`, `category_id?`, `supplier_id?`, `low_stock_only=False`, `active_only=True`, `limit=100` | Inspect current `quantity_on_hand` and `min_stock_level` per product variant. |
| `stock_in` | `variant_id`, `quantity`, `packaging_id?`, `supplier_id?`, `notes?` | Receive incoming stock (supports packaging multiplier and supplier tracking). |
| `stock_out` | `variant_id`, `quantity`, `packaging_id?`, `notes?` | Issue outgoing stock; rejects if available stock is insufficient. |
| `adjust_stock` | `variant_id`, `quantity`, `min_stock_level?`, `notes?` | Set a variant's stock balance to an exact physical count (`>= 0`). |
| `get_low_stock` | `category_id?`, `supplier_id?`, `limit=100` | Retrieve active variants at or below their minimum stock threshold. |
| `list_stock_transactions` | `variant_id?`, `supplier_id?`, `transaction_type?`, `limit=50` | Inspect recent `IN`, `OUT`, and `ADJUSTMENT` movements with resulting balances. |
| `list_suppliers` | `search?`, `active_only=True`, `limit=100` | List textile and material suppliers. |
| `create_supplier` | `name`, `phone?`, `email?`, `address?`, `gst_number?` | Create a new supplier record. |
| `update_supplier` | `supplier_id`, `name?`, `phone?`, `email?`, `address?`, `gst_number?`, `is_active?` | Update an existing supplier record. |
| `list_categories` | `active_only=True` | List categories for resolving `category_id`. |
| `list_units` | `active_only=True` | List measurement units for resolving `base_unit_id`. |

## 4. Connecting Claude Desktop

### Local (`stdio` transport)
Edit `claude_desktop_config.json`:
- Standard installer: `%APPDATA%\Claude\claude_desktop_config.json`
- Microsoft Store (MSIX) installer: `%LOCALAPPDATA%\Claude-Data\claude_<package_suffix>\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "stitchstock": {
      "command": "C:\\Users\\baluk\\stitchstock\\backend\\venv\\Scripts\\python.exe",
      "args": ["-m", "app.mcp.server", "--transport", "stdio"],
      "cwd": "C:\\Users\\baluk\\stitchstock\\backend",
      "env": {
        "PYTHONPATH": "C:\\Users\\baluk\\stitchstock\\backend"
      }
    }
  }
}
```

### Remote / Public Streamable HTTP
Once deployed publicly over HTTPS (for example `https://your-api.onrender.com/mcp`):
- In **Claude.ai / Claude Desktop Custom Connectors**, add the remote MCP server URL:
  `https://<your-public-backend-domain>/mcp?key=<MCP_API_KEY>`
- Or bridge via `npx mcp-remote https://<your-public-backend-domain>/mcp --header "Authorization: Bearer <MCP_API_KEY>"` in `claude_desktop_config.json`.

## 5. Public Deployment Configuration

- Set `DATABASE_URL` to your PostgreSQL connection string.
- Set `CORS_ORIGINS` to your deployed frontend URL(s) (e.g. `https://stitchstock.vercel.app`).
- Set `JWT_SECRET` and `MCP_API_KEY` to two different long random secrets.
- Set `MCP_ALLOWED_HOSTS` to your deployed backend hostname (or `*` for flexible reverse-proxy hosting).
- Set `MCP_STATELESS=true` if deploying behind multiple stateless worker instances without sticky sessions; keep `false` for standard single-instance deployments.
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
