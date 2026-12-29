from pathlib import Path

from pydantic_settings import BaseSettings

BASE_DIR = Path(__file__).resolve().parents[3]
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    PROJECT_NAME: str = "Khmer Word Spotting System"
    API_V1_STR: str = "/api"

    # AI Detection & Recognition Models
    YOLO_MODEL_PATH: str = str(BASE_DIR / "models" / "khmer_word_det_yolo26_words" / "weights" / "best.pt")
    YOLO_WEIGHTS_DIR: str = str(BASE_DIR / "models" / "khmer_word_det_yolo26_words" / "weights")
    CRNN_MODEL_PATH: str = str(
        BASE_DIR / "models" / "khmer_rec_crnn_v2" / "weights" / "best.pt" 
    )
    KHMER_LEXICON_PATH: str = str(BASE_DIR / "postprocessing" / "khmer_lexicon.txt")
    DETECTION_CONF_THRESHOLD: float = 0.25
    DETECTION_IOU_THRESHOLD: float = 0.7
    DETECTION_MAX_DET: int = 300
    PDF_RENDER_DPI: int = 150
    YOLO_BATCH_SIZE: int = 4
    
    # Database (defaults to local SQLite; overridden by DATABASE_URL in Docker/CI)
    POSTGRES_SERVER: str = "localhost"
    POSTGRES_USER: str = "postgres"
    POSTGRES_PASSWORD: str = "postgres"
    POSTGRES_DB: str = "app_db"
    POSTGRES_PORT: int = 5432
    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'kws_ai.db').as_posix()}"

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
