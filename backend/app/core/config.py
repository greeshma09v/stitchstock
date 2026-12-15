
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
ENV_FILE_PATH = BASE_DIR / ".env"


class Settings(BaseSettings):
    DATABASE_URL: str
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    MCP_ALLOWED_HOSTS: str = "*"
    MCP_STATELESS: bool = False

    # Secret used to sign login tokens. Generate one with:
    #   python -c "import secrets; print(secrets.token_urlsafe(48))"
    JWT_SECRET: str
    JWT_EXPIRE_MINUTES: int = 720

    # Shared secret that MCP clients must send. When unset, /mcp is disabled.
    MCP_API_KEY: str | None = None

    # Optional: create this owner account on startup if no users exist yet.
    INITIAL_OWNER_USERNAME: str | None = None
    INITIAL_OWNER_PASSWORD: str | None = None

    @field_validator("JWT_SECRET")
    @classmethod
    def validate_jwt_secret(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("JWT_SECRET must be at least 32 characters long")
        return value

    @field_validator("MCP_API_KEY")
    @classmethod
    def validate_mcp_api_key(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        if len(value.strip()) < 24:
            raise ValueError("MCP_API_KEY must be at least 24 characters long")
        return value.strip()

    @property
    def cors_origins_list(self) -> list[str]:
        # Browsers send origins without a trailing slash, so strip any that were configured.
        origins = [
            origin.strip().rstrip("/")
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]
        return origins or ["http://localhost:5173"]

    @property
    def mcp_allowed_hosts_list(self) -> list[str]:
        return [h.strip() for h in self.MCP_ALLOWED_HOSTS.split(",") if h.strip()]

    model_config = SettingsConfigDict(
        env_file=ENV_FILE_PATH,
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
