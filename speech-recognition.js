/**
 * Wraps the browser's native SpeechRecognition (Web Speech API) to capture
 * microphone audio and transcribe it to text client-side. No audio ever
 * leaves the browser — only the final transcript is sent to the backend.
 */
const SPEECH_LANG_MAP = { hi: 'hi-IN', ml: 'ml-IN', en: 'en-US' };

class SpeechRecognizer {
  constructor({ lang, onResult, onStart, onEnd, onError }) {
    const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;

    this.onResult = onResult || (() => {});
    this.onStart = onStart || (() => {});
    this.onEnd = onEnd || (() => {});
    this.onError = onError || (() => {});

    if (!SpeechRecognitionAPI) {
      window.appLogger.error('SpeechRecognition is not supported in this browser. Try Chrome or Edge.');
      this.supported = false;
      return;
    }

    this.supported = true;
    this.recognition = new SpeechRecognitionAPI();
    this.recognition.continuous = false;
    this.recognition.interimResults = false;
    this.recognition.maxAlternatives = 1;
    this.setLanguage(lang);

    this.recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      window.appLogger.info(`Recognized speech: "${transcript}"`);
      this.onResult(transcript);
    };

    this.recognition.onstart = () => {
      window.appLogger.info('Microphone listening...');
      this.onStart();
    };

    this.recognition.onend = () => {
      window.appLogger.info('Microphone stopped.');
      this.onEnd();
    };

    this.recognition.onerror = (event) => {
      window.appLogger.error(`Speech recognition error: ${event.error}`);
      this.onError(event.error);
    };
  }

  setLanguage(lang) {
    if (this.recognition) {
      this.recognition.lang = SPEECH_LANG_MAP[lang] || 'en-US';
    }
  }

  start() {
    if (!this.supported) return;
    try {
      this.recognition.start();
    } catch (e) {
      // start() throws if called while already running; safe to ignore.
      window.appLogger.warn(`Recognition start skipped: ${e.message}`);
    }
  }

  stop() {
    if (!this.supported) return;
    this.recognition.stop();
  }
}
