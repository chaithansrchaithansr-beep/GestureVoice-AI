import { getLanguageMeta } from "./languages";

let activeAudio: HTMLAudioElement | null = null;

export interface SpeakOptions {
  text: string;
  language?: string;
  voiceGender?: string;
  voiceName?: string | null;
  rate?: number;
  volume?: number;
  pitch?: number;
  serverAudioBase64?: string | null;
  serverMimeType?: string | null;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

export function getAvailableBrowserVoices(languageCode?: string): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  const voices = window.speechSynthesis.getVoices();
  if (!languageCode) return voices;
  const prefix = languageCode.toLowerCase();
  const matched = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  return matched.length > 0 ? matched : voices;
}

export function downloadAudioBase64(base64: string, mimeType: string, filename: string): void {
  const byteChars = atob(base64);
  const byteNums = new Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNums[i] = byteChars.charCodeAt(i);
  }
  const blob = new Blob([new Uint8Array(byteNums)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function speakMessage(opts: SpeakOptions): boolean {
  stopSpeaking();
  if (!opts.text?.trim()) return false;

  if (opts.serverAudioBase64 && opts.serverMimeType) {
    const audio = new Audio(`data:${opts.serverMimeType};base64,${opts.serverAudioBase64}`);
    audio.volume = Math.max(0, Math.min(1, opts.volume ?? 1));
    audio.playbackRate = Math.max(0.5, Math.min(2, opts.rate ?? 1));
    audio.onplay = () => opts.onStart?.();
    audio.onended = () => {
      if (activeAudio === audio) activeAudio = null;
      opts.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudio === audio) activeAudio = null;
      speakWithBrowserSynthesis(opts);
    };
    activeAudio = audio;
    void audio.play().catch(() => {
      speakWithBrowserSynthesis(opts);
    });
    return true;
  }

  return speakWithBrowserSynthesis(opts);
}

function speakWithBrowserSynthesis(opts: SpeakOptions): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    opts.onError?.("Speech synthesis is not supported in this browser.");
    return false;
  }

  // Chromium sometimes pauses speechSynthesis silently; resume clears stalled queue
  try {
    window.speechSynthesis.resume();
  } catch {
    // ignore
  }

  const meta = getLanguageMeta(opts.language);
  const utterance = new SpeechSynthesisUtterance(opts.text);
  utterance.lang = meta.bcp47;
  utterance.rate = Math.max(0.5, Math.min(2, opts.rate ?? 1));
  utterance.volume = Math.max(0, Math.min(1, opts.volume ?? 1));
  const defaultGenderPitch = opts.voiceGender?.toLowerCase() === "male" ? 0.82 : 1.04;
  utterance.pitch = Math.max(0.5, Math.min(2, opts.pitch ?? defaultGenderPitch));

  const voices = window.speechSynthesis.getVoices();
  if (opts.voiceName) {
    const exact = voices.find((v) => v.name === opts.voiceName);
    if (exact) utterance.voice = exact;
  }
  if (!utterance.voice && voices.length > 0) {
    const langVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith(meta.code.toLowerCase())
    );
    const pool = langVoices.length > 0 ? langVoices : voices;
    if (opts.voiceGender) {
      const genderHint = opts.voiceGender.toLowerCase();
      const genderMatch = pool.find((v) =>
        genderHint === "male"
          ? /male|david|mark|ravi|hemant|daniel|alex/i.test(v.name)
          : /female|zira|hazel|heera|kalpana|samantha|aria|google/i.test(v.name)
      );
      utterance.voice = genderMatch ?? pool[0];
    } else {
      utterance.voice = pool[0];
    }
  }

  utterance.onstart = () => opts.onStart?.();
  utterance.onend = () => opts.onEnd?.();
  utterance.onerror = (ev) => {
    opts.onEnd?.();
    if (ev.error && ev.error !== "interrupted" && ev.error !== "canceled") {
      opts.onError?.(`Browser speech error: ${ev.error}`);
    }
  };
  window.speechSynthesis.speak(utterance);
  return true;
}
