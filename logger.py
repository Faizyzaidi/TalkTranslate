"""
Application-wide logger for TalkTranslate.

Writes to stdout (visible in Render's log stream) AND to a rotating file on
disk under LOG_DIR, so every room join, speech event, translation call and
error is auditable. Import `logger` from this module anywhere in the app.
"""

import logging
import os
from logging.handlers import RotatingFileHandler

from app.config import settings


def setup_logger(name: str = "talktranslate") -> logging.Logger:
    os.makedirs(settings.LOG_DIR, exist_ok=True)

    logger = logging.getLogger(name)

    # Avoid duplicate handlers if setup_logger() is called more than once
    # (e.g. during test reloads).
    if logger.handlers:
        return logger

    logger.setLevel(settings.LOG_LEVEL)

    fmt = logging.Formatter(
        fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    console_handler = logging.StreamHandler()
    console_handler.setFormatter(fmt)
    logger.addHandler(console_handler)

    file_path = os.path.join(settings.LOG_DIR, settings.LOG_FILE)
    file_handler = RotatingFileHandler(
        file_path, maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(fmt)
    logger.addHandler(file_handler)

    logger.propagate = False
    return logger


logger = setup_logger()
