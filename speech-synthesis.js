/**
 * Wraps the browser's native SpeechSynthesis API to speak translated text
 * aloud in the listener's language, picking the closest available voice.
 */
const SYNTH_LANG_MAP = { hi: 'hi-IN', ml: 'ml-IN', en: 'en-US' };

class SpeechSynthesizer {
  constructor() {
    this.supported = 'speechSynthesis' in window;
    if (!this.supported) {
      window.appLogger.error('SpeechSynthesis is not supported in this browser.');
    }
  }

  speak(text, lang) {
    if (!this.supported || !text) return;

    const targetLang = SYNTH_LANG_MAP[lang] || 'en-US';
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLang;

    const voices = window.speechSynthesis.getVoices();
    const exactMatch = voices.find((v) => v.lang === targetLang);
    const looseMatch = voices.find((v) => v.lang.startsWith(lang));
    if (exactMatch || looseMatch) {
      utterance.voice = exactMatch || looseMatch;
    } else {
      window.appLogger.warn(`No installed voice found for '${targetLang}', using browser default.`);
    }

    utterance.onstart = () => window.appLogger.info(`Speaking (${targetLang}): "${text}"`);
    utterance.onerror = (e) => window.appLogger.error(`TTS playback error: ${e.error}`);

    window.speechSynthesis.speak(utterance);
  }
}
