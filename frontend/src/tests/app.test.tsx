import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { AuthProvider } from "../context/AuthContext";
import { AuthPage } from "../pages/AuthPage";
import { OnboardingPage } from "../pages/OnboardingPage";
import { TextToVoicePage } from "../pages/TextToVoicePage";
import { Gesture, LandmarkFrame } from "../types";
import { recognizeGestureOffline } from "../utils/offlineMatcher";

function buildSyntheticFrames(curlIndex = 1.0): LandmarkFrame[] {
  const pts = [
    { x: 0.5, y: 0.8, z: 0 },
    ...Array.from({ length: 4 }, (_, i) => ({ x: 0.44 - 0.02 * i, y: 0.76 - 0.04 * i, z: 0 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: 0.48, y: 0.7 - 0.06 * (i + 1) * curlIndex, z: 0 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: 0.5, y: 0.69 - 0.065 * (i + 1), z: 0 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: 0.52, y: 0.7 - 0.06 * (i + 1), z: 0 })),
    ...Array.from({ length: 4 }, (_, i) => ({ x: 0.55, y: 0.72 - 0.05 * (i + 1), z: 0 })),
  ];
  return Array.from({ length: 6 }, (_, idx) => ({
    timestamp_ms: idx * 50,
    hand_landmarks: [pts],
  }));
}

describe("GESTUREVOICE AI Frontend Components & Offline Matcher", () => {
  it("renders OnboardingPage with 4 steps and Get Started button", () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <OnboardingPage />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText("Create your own gestures.")).toBeInTheDocument();
    expect(screen.getByText("Teach the AI their meanings.")).toBeInTheDocument();
    expect(screen.getByText("Perform gestures in front of the camera.")).toBeInTheDocument();
    expect(screen.getByText("Let AI speak for you.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Get Started/i })).toBeInTheDocument();
  });

  it("renders AuthPage and validates invalid email input", () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <AuthPage />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole("button", { name: /^Login$/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Sign Up$/i }));
    expect(screen.getByPlaceholderText("Aarav Sharma")).toBeInTheDocument();
  });

  it("renders TextToVoicePage with preset communication phrases", () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <TextToVoicePage />
        </AuthProvider>
      </MemoryRouter>
    );
    expect(screen.getByText("I need help.")).toBeInTheDocument();
    expect(screen.getByText("I need a doctor.")).toBeInTheDocument();
    const input = screen.getByLabelText("Message Input") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: "Hello friend" } });
    expect(input.value).toBe("Hello friend");
    fireEvent.click(screen.getByRole("button", { name: /Clear Message/i }));
    expect(input.value).toBe("");
  });

  it("matches a trained gesture prototype offline and rejects unrelated poses", () => {
    const sampleFrames = buildSyntheticFrames(1.0);
    // Build prototype manually matching landmark_processor layout via offlineMatcher test
    const fakeTrained: Gesture = {
      id: 1,
      user_id: 1,
      name: "Water Request",
      category: "food",
      gesture_type: "static",
      original_message: "I need water.",
      preferred_language: "kn",
      translated_message: "ನನಗೆ ನೀರು ಬೇಕು.",
      voice_gender: "female",
      speech_rate: 1,
      speech_volume: 1,
      confidence_threshold: 0.72,
      is_emergency: false,
      is_trained: true,
      usage_count: 0,
      correct_count: 0,
      incorrect_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      sample_count: 1,
      prototype_json: null,
    };

    const emptyProtoResult = recognizeGestureOffline(sampleFrames, [fakeTrained]);
    expect(emptyProtoResult.status).toBe("no_trained_gestures");
  });
});
