/**
 * Text-to-Speech (TTS) Voice Engine for TV Dashboard & Live Announcements
 * Uses native Web SpeechSynthesis with Spanish voice detection and fallbacks.
 */

export interface SpeechOptions {
  rate?: number;
  pitch?: number;
  volume?: number;
  lang?: string;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (err: any) => void;
}

let activeUtterance: SpeechSynthesisUtterance | null = null;

// Find best available Spanish voice
export function getSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;

  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    // Filter Spanish voices
    const spanishVoices = voices.filter(
      (v) =>
        v.lang.toLowerCase().startsWith('es') ||
        v.lang.toLowerCase().includes('spanish') ||
        v.name.toLowerCase().includes('spanish') ||
        v.name.toLowerCase().includes('español')
    );

    if (spanishVoices.length === 0) {
      // Return default voice if no explicit Spanish voice
      return voices.find((v) => v.default) || voices[0] || null;
    }

    // Preferred natural/neural voices
    const naturalVoice = spanishVoices.find(
      (v) =>
        v.name.toLowerCase().includes('natural') ||
        v.name.toLowerCase().includes('google') ||
        v.name.toLowerCase().includes('neural') ||
        v.name.toLowerCase().includes('paulina') ||
        v.name.toLowerCase().includes('monica') ||
        v.name.toLowerCase().includes('jorge') ||
        v.name.toLowerCase().includes('helena') ||
        v.name.toLowerCase().includes('sabina') ||
        v.name.toLowerCase().includes('alvaro')
    );

    return naturalVoice || spanishVoices[0];
  } catch (e) {
    return null;
  }
}

/**
 * Speak announcement message clearly in Spanish
 */
export function speakBroadcastMessage(message: string, options?: SpeechOptions): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  try {
    // Cancel any previous speech to avoid overlapping
    stopSpeaking();

    const cleanText = message.replace(/[*_#~]/g, '').trim();
    if (!cleanText) return;

    // Natural introductory prefix for TV broadcasting if not present
    let speechText = cleanText;
    const lower = cleanText.toLowerCase();
    if (!lower.startsWith('atención') && !lower.startsWith('aviso') && !lower.startsWith('urgente') && !lower.startsWith('comunicado')) {
      speechText = `Atención: ${cleanText}`;
    }

    const utterance = new SpeechSynthesisUtterance(speechText);
    utterance.lang = options?.lang || 'es-MX';
    utterance.rate = options?.rate ?? 0.95; // 0.95 rate ensures excellent intelligibility in large rooms/TVs
    utterance.pitch = options?.pitch ?? 1.0;
    utterance.volume = options?.volume ?? 1.0;

    const voice = getSpanishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    }

    utterance.onstart = () => {
      activeUtterance = utterance;
      options?.onStart?.();
    };

    utterance.onend = () => {
      activeUtterance = null;
      options?.onEnd?.();
    };

    utterance.onerror = (err) => {
      console.warn('Speech synthesis error:', err);
      activeUtterance = null;
      options?.onError?.(err);
    };

    activeUtterance = utterance;

    // Handle voice list loading on Chrome/Safari
    const voices = window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
        const loadedVoice = getSpanishVoice();
        if (loadedVoice) {
          utterance.voice = loadedVoice;
          utterance.lang = loadedVoice.lang;
        }
        window.speechSynthesis.speak(utterance);
      };
    } else {
      window.speechSynthesis.speak(utterance);
    }
  } catch (err) {
    console.error('Failed to execute SpeechSynthesis:', err);
  }
}

/**
 * Stop any current speech
 */
export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      activeUtterance = null;
    } catch (e) {}
  }
}

/**
 * Check if Speech Synthesis is supported by browser
 */
export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}
