"""
Download the TalkTranslate translation model once.

Run from backend:
    python download_model.py

The model is stored in backend/models/nllb-200-distilled-600M.
After this, set TRANSLATION_MODEL=./models/nllb-200-distilled-600M and
TRANSLATION_LOCAL_FILES_ONLY=true for fully offline inference.
"""

from pathlib import Path

from huggingface_hub import snapshot_download

MODEL_ID = "facebook/nllb-200-distilled-600M"
MODEL_DIR = Path(__file__).resolve().parent / "models" / "nllb-200-distilled-600M"

MODEL_DIR.mkdir(parents=True, exist_ok=True)

print(f"Downloading {MODEL_ID}")
print(f"Destination: {MODEL_DIR}")

snapshot_download(
    repo_id=MODEL_ID,
    local_dir=str(MODEL_DIR),
)

print("\nModel download complete.")
print("Use these .env values for offline inference:")
print(f"TRANSLATION_MODEL=./models/nllb-200-distilled-600M")
print("TRANSLATION_LOCAL_FILES_ONLY=true")
