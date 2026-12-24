# TalkTranslate — Local Hugging Face Translation

Real-time two-person speech translation over WebSockets.

**Pipeline**

```text
Microphone
   ↓
Browser SpeechRecognition
   ↓
FastAPI WebSocket
   ↓
Local Hugging Face NLLB-200
   ↓
Translated text
   ↓
WebSocket
   ↓
Browser SpeechSynthesis
```

The translation step no longer uses `deep-translator`, Google Translate,
MyMemory, Google Cloud, Azure, or another translation API. The NLLB model
runs inside the local Python backend after its model files have been
downloaded.

The project currently supports:

- Hindi: `hi`
- Malayalam: `ml`
- English: `en`

NLLB uses the language codes `hin_Deva`, `mal_Mlym`, and `eng_Latn`.

## 1. Install on Windows

Open Anaconda Prompt or PowerShell:

```powershell
cd talktranslate\backend

conda create -n talktranslate python=3.11 -y
conda activate talktranslate

pip install -r requirements.txt
```

If you already have a working Conda environment, you can simply activate it
and install the requirements.

## 2. Download the model

The first download requires internet access:

```powershell
python download_model.py
```

This downloads:

```text
backend\models\nllb-200-distilled-600M\
```

The model is about the size of a several-hundred-million-parameter
checkpoint, so the first download can take time and disk space.

Alternatively, you can skip `download_model.py`: the backend will download
the model automatically the first time it runs because
`TRANSLATION_LOCAL_FILES_ONLY=false` by default.

## 3. Make inference fully offline

After the download, copy `.env.example` to `.env` and use:

```env
TRANSLATION_MODEL=./models/nllb-200-distilled-600M
TRANSLATION_LOCAL_FILES_ONLY=true
TRANSLATION_DEVICE=auto
TRANSLATION_NUM_BEAMS=2
PRELOAD_TRANSLATION_MODEL=true
```

Now the translation service does not need a translation API or internet
connection.

## 4. Run backend

From `talktranslate\backend`:

```powershell
conda activate talktranslate
uvicorn app.main:app --reload --port 8000
```

You should see logs similar to:

```text
TalkTranslate v2.0.0-local-hf starting up.
Local HF translation model: ./models/nllb-200-distilled-600M
Translation device: auto
Preloading local translation model...
Local translation model loaded successfully.
```

## 5. Run frontend

Open another terminal:

```powershell
cd talktranslate\frontend
python -m http.server 5500
```

Open:

```text
http://localhost:5500
```

Open the page in two browser tabs/windows.

Example:

```text
Person A
Language: Hindi
Room: demo

Person B
Language: Malayalam
Room: demo
```

Person A speaks Hindi. The backend translates Hindi → Malayalam locally,
then Person B's browser displays and speaks the Malayalam result.

The reverse direction works the same way.

## 6. GPU acceleration

If you have an NVIDIA GPU with a compatible PyTorch/CUDA installation,
set:

```env
TRANSLATION_DEVICE=cuda
```

Otherwise keep:

```env
TRANSLATION_DEVICE=auto
```

`auto` chooses CUDA when available and otherwise CPU.

For faster real-time CPU inference, keep:

```env
TRANSLATION_NUM_BEAMS=2
```

For potentially better/slower generation:

```env
TRANSLATION_NUM_BEAMS=4
```

## 7. Important: what is local?

There are two separate things:

1. **Model download** — Hugging Face is contacted once to obtain the model.
2. **Translation inference** — after the model is available locally, text is
   translated by PyTorch/Transformers on your computer.

For strict offline operation, use the local model directory and:

```env
TRANSLATION_LOCAL_FILES_ONLY=true
```

The code does not call Google Translate, MyMemory, Google Cloud, or Azure.

## 8. Current project structure

```text
talktranslate/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── translation_service.py
│   │   └── routes/
│   │       └── ws_routes.py
│   ├── download_model.py
│   ├── requirements.txt
│   ├── .env.example
│   └── models/                 # generated locally, not committed
└── frontend/
    ├── index.html
    ├── css/
    └── js/
```

## 9. Translation implementation

The backend loads the model once and reuses it:

```python
tokenizer = AutoTokenizer.from_pretrained(model_name)
model = AutoModelForSeq2SeqLM.from_pretrained(model_name)
model.to(device)
model.eval()
```

For each request, NLLB is given the source language and the target language
token. The target token is passed through `forced_bos_token_id`.

The service also keeps a small in-memory cache so repeated phrases do not
need to be generated again.

## 10. Notes

NLLB-200 distilled 600M is a research-oriented multilingual translation
checkpoint. Its model card notes that it is intended for research and that
long inputs beyond its training range can degrade translation quality.
Keep real-time speech chunks reasonably short.

If this project will be used commercially, review the model's
CC-BY-NC-4.0 license before deployment.

## 11. WebSocket protocol

Client → server:

```json
{"type":"join","person":"A","language":"hi"}
{"type":"speech","text":"आप कैसे हैं?","source_lang":"hi"}
{"type":"leave"}
```

Server → client:

```json
{
  "type":"translation",
  "person":"A",
  "original_text":"आप कैसे हैं?",
  "original_lang":"hi",
  "translated_text":"സുഖമാണോ?",
  "translated_lang":"ml",
  "timestamp":"..."
}
```
