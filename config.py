"""
Central configuration for TalkTranslate.
"""

import os
from typing import Dict, List


class Settings:
    APP_NAME: str = "TalkTranslate"
    APP_VERSION: str = "2.0.0-local-hf"

    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    LOG_DIR: str = os.getenv("LOG_DIR", "logs")
    LOG_FILE: str = os.getenv("LOG_FILE", "app.log")

    ALLOWED_ORIGINS: List[str] = [
        origin.strip()
        for origin in os.getenv("ALLOWED_ORIGINS", "*").split(",")
    ]

    SUPPORTED_LANGUAGES: Dict[str, str] = {
        "hi": "Hindi",
        "ml": "Malayalam",
        "en": "English",
    }

    MAX_TEXT_LENGTH: int = int(os.getenv("MAX_TEXT_LENGTH", "1000"))

    # ---------------- Local Hugging Face translation ----------------
    # NLLB-200 distilled 600M supports Hindi, Malayalam, English and many
    # other languages. The model is downloaded once and then runs locally.
    # You can replace this with a local directory containing the model.
    TRANSLATION_MODEL: str = os.getenv(
        "TRANSLATION_MODEL",
        "facebook/nllb-200-distilled-600M",
    )

    # false = first run may download from Hugging Face; later runs use cache.
    # true  = never access the network; the model must already be cached/local.
    TRANSLATION_LOCAL_FILES_ONLY: bool = (
        os.getenv("TRANSLATION_LOCAL_FILES_ONLY", "false").lower()
        in ("1", "true", "yes")
    )

    # auto -> CUDA if available, otherwise CPU.
    TRANSLATION_DEVICE: str = os.getenv("TRANSLATION_DEVICE", "auto")

    # Generation settings. Lower beams are faster; higher beams can improve
    # quality at the cost of latency.
    TRANSLATION_NUM_BEAMS: int = int(os.getenv("TRANSLATION_NUM_BEAMS", "2"))
    TRANSLATION_MAX_INPUT_TOKENS: int = int(
        os.getenv("TRANSLATION_MAX_INPUT_TOKENS", "256")
    )
    TRANSLATION_MAX_OUTPUT_TOKENS: int = int(
        os.getenv("TRANSLATION_MAX_OUTPUT_TOKENS", "256")
    )

    # Load the model when FastAPI starts instead of waiting for first speech.
    PRELOAD_TRANSLATION_MODEL: bool = (
        os.getenv("PRELOAD_TRANSLATION_MODEL", "true").lower()
        in ("1", "true", "yes")
    )

    TRANSLATE_CACHE_MAX_SIZE: int = int(
        os.getenv("TRANSLATE_CACHE_MAX_SIZE", "500")
    )


settings = Settings()
