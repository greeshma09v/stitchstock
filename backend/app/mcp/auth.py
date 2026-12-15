import json
from urllib.parse import parse_qs

from app.core.security import secrets_match


class MCPApiKeyMiddleware:
    """Require MCP_API_KEY on every /mcp request.

    Clients send it as `Authorization: Bearer <key>` (preferred) or, for clients
    that only accept a URL, as `?key=<key>`. If no key is configured, /mcp is off.
    """

    def __init__(self, app, api_key: str | None, path_prefix: str = "/mcp"):
        self.app = app
        self.api_key = api_key
        self.path_prefix = path_prefix

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith(self.path_prefix):
            await self.app(scope, receive, send)
            return

        if scope.get("method") == "OPTIONS":
            # CORS preflight carries no credentials.
            await self.app(scope, receive, send)
            return

        if not self.api_key:
            await self._reject(send, 503, "MCP endpoint is disabled. Set MCP_API_KEY to enable it.")
            return

        provided = None
        for name, value in scope.get("headers", []):
            if name == b"authorization":
                text = value.decode("latin-1")
                if text.lower().startswith("bearer "):
                    provided = text[7:].strip()
                break
        if provided is None:
            query = parse_qs(scope.get("query_string", b"").decode("latin-1"))
            provided = (query.get("key") or [None])[0]

        if not secrets_match(provided, self.api_key):
            await self._reject(send, 401, "Invalid or missing MCP API key")
            return

        await self.app(scope, receive, send)

    @staticmethod
    async def _reject(send, status_code: int, detail: str):
        body = json.dumps({"detail": detail}).encode("utf-8")
        headers = [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode()),
        ]
        if status_code == 401:
            headers.append((b"www-authenticate", b"Bearer"))
        await send({"type": "http.response.start", "status": status_code, "headers": headers})
        await send({"type": "http.response.body", "body": body})
