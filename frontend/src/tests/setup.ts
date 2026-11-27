import "@testing-library/jest-dom";
import { vi } from "vitest";

Object.defineProperty(window, "speechSynthesis", {
  writable: true,
  value: {
    speak: vi.fn(),
    cancel: vi.fn(),
    getVoices: vi.fn(() => []),
  },
});

if (typeof window.SpeechSynthesisUtterance === "undefined") {
  (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
    text = "";
    lang = "en-US";
    rate = 1;
    volume = 1;
    pitch = 1;
    constructor(text: string) {
      this.text = text;
    }
  };
}
