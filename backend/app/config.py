from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Oboros"
    environment: str = "dev"
    database_url: str = "postgresql+psycopg://oboros:oboros@localhost:5432/oboros"
    cors_origins: str = "http://localhost:3000"

    # Secrets
    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    master_key_b64: str
    otp_pepper: str

    # Cookie de session (HttpOnly)
    cookie_name: str = "ag_token"
    cookie_secure: bool = False

    # OTP
    otp_delivery: str = "console"  # console | smtp | sms
    require_login_2fa: bool = True
    otp_ttl_minutes: int = 10
    otp_max_attempts: int = 5
    otp_resend_seconds: int = 60
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "Oboros <no-reply@localhost>"
    sms_provider: str = "twilio"  # twilio | infobip
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from: str = ""
    infobip_base_url: str = ""
    infobip_api_key: str = ""
    infobip_sender: str = "Oboros"

    # Stockage / fichiers
    storage_dir: str = "/data/storage"
    max_upload_mb: int = 25

    # IA locale
    ollama_enabled: bool = True
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "mistral"
    ollama_timeout: int = 180
    presidio_min_score: float = 0.5
    ocr_lang: str = "fra+eng"

    # Bootstrap admin
    admin_email: str | None = None
    admin_password: str | None = None


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
