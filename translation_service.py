"""
Local Hugging Face translation service for TalkTranslate.

Uses Meta's NLLB-200 distilled 600M model locally through Transformers.
After the first model download, translation inference does not call a
translation API. The model can also be pointed at a local directory for
fully offline operation.

Supported TalkTranslate languages:
    hi -> hin_Deva
    ml -> mal_Mlym
    en -> eng_Latn
"""

import asyncio
import os
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Dict, List, Tuple, Optional

import torch
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

from app.config import settings
from app.logger import logger

_executor = ThreadPoolExecutor(max_workers=2)
_model = None
_tokenizer = None
_device = None
_model_lock = threading.Lock()

_cache: Dict[Tuple[str, str, str], str] = {}
_cache_order: List[Tuple[str, str, str]] = []

NLLB_LANG_MAP = {
    "hi": "hin_Deva",
    "ml": "mal_Mlym",
    "en": "eng_Latn",
}


class TranslationError(Exception):
    """Raised when local model translation fails."""


def _cache_get(key):
    return _cache.get(key)


def _cache_put(key, value):
    if key in _cache:
        return
    if len(_cache_order) >= settings.TRANSLATE_CACHE_MAX_SIZE:
        oldest = _cache_order.pop(0)
        _cache.pop(oldest, None)
    _cache[key] = value
    _cache_order.append(key)


def _get_device():
    requested = settings.TRANSLATION_DEVICE.lower()
    if requested == "cuda" and torch.cuda.is_available():
        return torch.device("cuda")
    if requested == "cpu":
        return torch.device("cpu")
    return torch.device("cuda" if torch.cuda.is_available() else "cpu")


def _load_model():
    global _model, _tokenizer, _device

    if _model is not None:
        return

    with _model_lock:
        if _model is not None:
            return

        _device = _get_device()
        model_name = settings.TRANSLATION_MODEL

        logger.info("Loading local Hugging Face translation model: %s", model_name)
        logger.info("Translation device: %s", _device)

        # local_files_only=True can be enabled after the model has been
        # downloaded once, allowing completely offline inference.
        local_only = settings.TRANSLATION_LOCAL_FILES_ONLY

        _tokenizer = AutoTokenizer.from_pretrained(
            model_name,
            local_files_only=local_only,
        )
        _model = AutoModelForSeq2SeqLM.from_pretrained(
            model_name,
            local_files_only=local_only,
        )

        _model.to(_device)
        _model.eval()

        logger.info("Local translation model loaded successfully.")


def _translate_sync(text: str, source_lang: str, target_lang: str) -> str:
    _load_model()

    src = NLLB_LANG_MAP.get(source_lang)
    tgt = NLLB_LANG_MAP.get(target_lang)

    if not src or not tgt:
        raise TranslationError(
            f"Unsupported translation language: {source_lang} -> {target_lang}"
        )

    # NLLB expects the source language on the tokenizer and the target
    # language token as forced BOS during generation.
    _tokenizer.src_lang = src

    inputs = _tokenizer(
        text,
        return_tensors="pt",
        truncation=True,
        max_length=settings.TRANSLATION_MAX_INPUT_TOKENS,
    )
    inputs = {k: v.to(_device) for k, v in inputs.items()}

    forced_bos_token_id = _tokenizer.convert_tokens_to_ids(tgt)

    with _model_lock:
        with torch.inference_mode():
            generated = _model.generate(
                **inputs,
                forced_bos_token_id=forced_bos_token_id,
                max_length=settings.TRANSLATION_MAX_OUTPUT_TOKENS,
                num_beams=settings.TRANSLATION_NUM_BEAMS,
                do_sample=False,
            )

    result = _tokenizer.batch_decode(
        generated,
        skip_special_tokens=True,
        clean_up_tokenization_spaces=True,
    )[0].strip()

    if not result:
        raise TranslationError("The local model returned an empty translation.")

    return result


async def translate_text(text: str, source_lang: str, target_lang: str) -> str:
    """Translate text locally with the Hugging Face NLLB model."""
    text = (text or "").strip()[: settings.MAX_TEXT_LENGTH]

    if not text:
        return ""

    if source_lang == target_lang:
        return text

    if source_lang not in NLLB_LANG_MAP or target_lang not in NLLB_LANG_MAP:
        raise TranslationError(
            f"Unsupported language pair: {source_lang} -> {target_lang}"
        )

    cache_key = (text, source_lang, target_lang)
    cached = _cache_get(cache_key)
    if cached is not None:
        return cached

    loop = asyncio.get_running_loop()

    try:
        result = await loop.run_in_executor(
            _executor,
            _translate_sync,
            text,
            source_lang,
            target_lang,
        )
    except Exception as exc:
        logger.exception(
            "Local Hugging Face translation failed [%s -> %s]: %s",
            source_lang,
            target_lang,
            exc,
        )
        raise TranslationError(str(exc)) from exc

    _cache_put(cache_key, result)
    logger.info(
        "Translated locally [%s -> %s]: '%s' -> '%s'",
        source_lang,
        target_lang,
        text,
        result,
    )
    return result


def preload_model():
    """Load the model during application startup."""
    _load_model()
