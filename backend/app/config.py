"""
Application configuration.

All settings come from environment variables (or a local ``.env`` file). Nothing in this
module touches the network or the database. ``Settings.validate()`` is called from the
application lifespan and fails closed for unsafe production configurations.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

_INSECURE_SECRETS = {"", "changeme", "secret", "dev", "dev_key", "patent-engine-enterprise-secret-key-38491823901"}


def normalize_db_url(url: str) -> str:
    url = url.strip()
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://") :]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- Runtime ---------------------------------------------------------------------------
    ENVIRONMENT: Literal["development", "test", "production"] = "development"
    PROJECT_NAME: str = "Prior-Art Search Engine"
    APP_VERSION: str = "4.0.0"
    LOG_LEVEL: str = "INFO"

    # Demo mode seeds two demonstration organisations with known passwords. Never allowed in production.
    DEMO_MODE: bool = True
    DEMO_PASSWORD: str = "demo-password-2026"  # noqa: S105 - demo accounts only; refused in production

    # --- Security --------------------------------------------------------------------------
    JWT_SECRET_KEY: str = Field(default="", description="HMAC secret for session tokens. Required in production.")
    SESSION_TTL_MINUTES: int = 8 * 60
    SESSION_COOKIE_NAME: str = "pase_session"
    CSRF_COOKIE_NAME: str = "pase_csrf"
    COOKIE_SECURE: bool = False  # forced to True in production
    CORS_ORIGINS: Annotated[list[str], NoDecode] = Field(
        default_factory=lambda: ["http://localhost:3000", "http://127.0.0.1:3000"]
    )
    PASSWORD_RESET_TTL_MINUTES: int = 30
    MAX_REQUEST_BYTES: int = 1_000_000
    SEARCH_RATE_LIMIT: str = "20/minute"
    AUTH_RATE_LIMIT: str = "10/minute"
    MAX_CONCURRENT_SEARCHES: int = 4

    # --- Database --------------------------------------------------------------------------
    # Development defaults to a local SQLite file. Production requires PostgreSQL.
    DATABASE_URL: str = "sqlite:///data/app.db"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 10
    # Optional separate role used to run migrations / apply RLS policies (PostgreSQL only).
    DATABASE_ADMIN_URL: str | None = None
    # Run Alembic migrations at startup. Production deployments run them as a release step instead.
    DB_AUTO_MIGRATE: bool = True

    # --- Corpus ----------------------------------------------------------------------------
    CORPUS_PATH: str = "data/corpus/epo_h01m.jsonl.gz"
    SYNTHETIC_FIXTURES_PATH: str = "data/fixtures/synthetic_patents.json"
    # Which records are searchable. "authentic": the EPO corpus (default). "synthetic": the clearly
    # labelled fabricated fixtures only (tests / offline UI demos). The two are never mixed.
    CORPUS_MODE: Literal["authentic", "synthetic"] = "authentic"
    LOAD_CORPUS_ON_STARTUP: bool = True

    # --- Retrieval -------------------------------------------------------------------------
    EMBEDDING_PROVIDER: Literal["local", "none"] = "local"
    EMBEDDING_MODEL: str = "BAAI/bge-small-en-v1.5"
    # Off by default: on the EPO H01M benchmark (eval/results/epo_h01m_benchmark.md) the local
    # cross-encoder gave no measurable ranking gain over hybrid fusion and added ~2 s median latency.
    RERANKER_PROVIDER: Literal["local", "cohere", "none"] = "none"
    RERANKER_MODEL: str = "Xenova/ms-marco-MiniLM-L-6-v2"
    MODEL_CACHE_DIR: str = "data/models"
    QDRANT_URL: str | None = None  # e.g. http://qdrant:6333 ; when unset an embedded local store is used
    QDRANT_PATH: str = "data/qdrant"
    QDRANT_API_KEY: str | None = None
    QDRANT_COLLECTION: str = "patent_passages"
    BUILD_DENSE_INDEX_ON_STARTUP: bool = True
    # Sections embedded for dense retrieval. Abstract + claims (about 7k passages for the EP
    # corpus) keeps the build to minutes on a laptop CPU; adding DESCRIPTION (about 65k
    # paragraphs) improves passage-level semantic localisation at roughly ten times the cost.
    DENSE_SECTIONS: Annotated[list[str], NoDecode] = Field(default_factory=lambda: ["ABSTRACT", "CLAIM"])
    RRF_K: int = 60
    LEXICAL_CANDIDATES: int = 50
    DENSE_CANDIDATES: int = 50
    RERANK_CANDIDATES: int = 20
    FINAL_RESULTS: int = 10
    EVIDENCE_CANDIDATES: int = 10
    MAX_CLAIM_CHARS: int = 10_000
    SEARCH_DEADLINE_S: float = 60.0

    # --- External AI providers (optional) ---------------------------------------------------
    # "deny" blocks every external AI call platform-wide. "allow" permits them unless the request
    # or matter is confidential.
    EXTERNAL_AI_POLICY: Literal["allow", "deny"] = "allow"
    GOOGLE_API_KEY: str | None = None
    GEMINI_MODEL: str = "gemini-2.5-flash"
    COHERE_API_KEY: str | None = None
    COHERE_RERANK_MODEL: str = "rerank-v3.5"
    PROVIDER_TIMEOUT_S: float = 15.0

    # --- Email -----------------------------------------------------------------------------
    EMAIL_BACKEND: Literal["spool", "smtp", "console"] = "spool"
    EMAIL_SPOOL_DIR: str = "data/email_spool"
    SMTP_HOST: str | None = None
    SMTP_PORT: int = 587
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    SMTP_FROM: str = "noreply@example.invalid"
    SMTP_TLS: bool = True
    FRONTEND_URL: str = "http://localhost:3000"

    @field_validator("DENSE_SECTIONS", mode="before")
    @classmethod
    def _split_sections(cls, v: object) -> object:
        if isinstance(v, str):
            if v.strip().startswith("["):
                import json

                v = json.loads(v)
            else:
                return [x.strip().upper() for x in v.split(",") if x.strip()]
        return [str(x).upper() for x in v] if isinstance(v, list) else v

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            stripped = v.strip()
            if stripped.startswith("["):
                import json

                return json.loads(stripped)
            return [o.strip() for o in stripped.split(",") if o.strip()]
        return v

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT == "production"

    @property
    def normalized_database_url(self) -> str:
        return normalize_db_url(self.DATABASE_URL)

    @property
    def normalized_admin_url(self) -> str | None:
        return normalize_db_url(self.DATABASE_ADMIN_URL) if self.DATABASE_ADMIN_URL else None

    @property
    def cookie_secure(self) -> bool:
        return self.COOKIE_SECURE or self.is_production

    def config_problems(self) -> list[str]:
        """
        Returns a list of configuration problems. In production any problem is fatal.
        Outside production the same problems are returned so they can be logged as warnings.
        """
        problems: list[str] = []
        if self.JWT_SECRET_KEY.strip() in _INSECURE_SECRETS or len(self.JWT_SECRET_KEY.strip()) < 32:
            problems.append("JWT_SECRET_KEY must be set to a random secret of at least 32 characters.")
        if self.is_production:
            if self.normalized_database_url.startswith("sqlite"):
                problems.append("SQLite is not supported in production; set DATABASE_URL to PostgreSQL.")
            if self.DEMO_MODE:
                problems.append("DEMO_MODE must be false in production (it seeds accounts with known passwords).")
            if "*" in self.CORS_ORIGINS:
                problems.append("CORS_ORIGINS must list explicit origins in production.")
            if self.EMAIL_BACKEND != "smtp":
                problems.append("EMAIL_BACKEND must be 'smtp' in production (spool files contain one-time links).")
            elif not self.SMTP_HOST:
                problems.append("EMAIL_BACKEND=smtp requires SMTP_HOST.")
            if self.CORPUS_MODE != "authentic":
                problems.append("CORPUS_MODE must be 'authentic' in production (synthetic fixtures are test data).")
            if not self.FRONTEND_URL.startswith("https://"):
                problems.append("FRONTEND_URL must be an https:// URL in production.")
        return problems


@lru_cache
def get_settings() -> Settings:
    return Settings()


def reset_settings_cache() -> None:
    get_settings.cache_clear()
