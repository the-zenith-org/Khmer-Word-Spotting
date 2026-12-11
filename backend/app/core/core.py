from pathlib import Path

from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    PROJECT_NAME: str = "Khmer Word Spotting System"
    API_V1_STR: str = "/api"

    # AI Detection Model
    YOLO_MODEL_PATH: str = str(BASE_DIR / "khmer_word_det_v2_words" / "weights" / "last.pt")
    YOLO_WEIGHTS_DIR: str = str(BASE_DIR / "khmer_word_det_v2_words" / "weights")
    DETECTION_CONF_THRESHOLD: float = 0.25
    DETECTION_IOU_THRESHOLD: float = 0.7
    DETECTION_MAX_DET: int = 300
    
    # Database
    POSTGRES_SERVER: str = "db"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "app_db"
    POSTGRES_PORT: int = 5432
    DATABASE_URL: str = (
        f"postgresql+psycopg://{POSTGRES_USER}:{POSTGRES_PASSWORD}@{POSTGRES_SERVER}:{POSTGRES_PORT}/{POSTGRES_DB}"
    )

    # CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "*",
    ]

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
