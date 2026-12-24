from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.logger import logger
from app.routes import health, ws_routes
from app.translation_service import preload_model
import asyncio

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Real-time speech-to-speech translation over WebSockets.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(ws_routes.router)


@app.on_event("startup")
async def startup_event():
    logger.info("=" * 60)
    logger.info("%s v%s starting up.", settings.APP_NAME, settings.APP_VERSION)
    logger.info("Supported languages: %s", settings.SUPPORTED_LANGUAGES)
    logger.info("Allowed CORS origins: %s", settings.ALLOWED_ORIGINS)
    logger.info("Local HF translation model: %s", settings.TRANSLATION_MODEL)
    logger.info("Translation device: %s", settings.TRANSLATION_DEVICE)
    if settings.PRELOAD_TRANSLATION_MODEL:
        logger.info("Preloading local translation model...")
        await asyncio.to_thread(preload_model)
    logger.info("=" * 60)


@app.on_event("shutdown")
async def shutdown_event():
    logger.info("%s shutting down.", settings.APP_NAME)
