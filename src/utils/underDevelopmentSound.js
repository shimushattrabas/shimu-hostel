// Small, original notification tone for the shared under-development popup.
// Adjust this object to tune or disable the sound without touching UI code.
export const UNDER_DEVELOPMENT_SOUND = {
  enabled: true,
  volume: 0.055,
  durationSeconds: 0.2,
  startFrequency: 660,
  endFrequency: 880,
  minimumGapMs: 200,
};

let audioContext = null;
let listenersAttached = false;
let lastPlayedAt = 0;

const getAudioContext = () => {
  if (typeof window === "undefined") return null;

  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  if (!audioContext) audioContext = new AudioContextConstructor();
  return audioContext;
};

const resumeAudioContext = (context) => {
  if (!context || context.state !== "suspended") return;

  try {
    const result = context.resume();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // Audio is best-effort; the popup must still work.
  }
};

// Prime the audio context from a real user gesture so browser autoplay rules
// do not block the first notification. Installed once by MealActionPopup.
export const unlockUnderDevelopmentAudio = () => {
  if (listenersAttached || typeof document === "undefined") return;
  listenersAttached = true;

  const unlock = () => {
    const context = getAudioContext();
    resumeAudioContext(context);

    if (context && context.state === "running") {
      document.removeEventListener("pointerdown", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    }
  };

  document.addEventListener("pointerdown", unlock, true);
  document.addEventListener("keydown", unlock, true);
};

export const playUnderDevelopmentSound = () => {
  if (!UNDER_DEVELOPMENT_SOUND.enabled || typeof window === "undefined") return;

  const now = Date.now();
  if (now - lastPlayedAt < UNDER_DEVELOPMENT_SOUND.minimumGapMs) return;
  lastPlayedAt = now;

  try {
    const context = getAudioContext();
    if (!context) return;

    if (context.state === "suspended") {
      resumeAudioContext(context);
      // If the browser has not allowed audio yet, skip silently. The popup is
      // unaffected and later openings can still play once audio is unlocked.
      if (context.state !== "running") return;
    }

    const start = context.currentTime;
    const duration = UNDER_DEVELOPMENT_SOUND.durationSeconds;

    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(UNDER_DEVELOPMENT_SOUND.startFrequency, start);
    oscillator.frequency.exponentialRampToValueAtTime(
      UNDER_DEVELOPMENT_SOUND.endFrequency,
      start + duration * 0.6
    );

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(UNDER_DEVELOPMENT_SOUND.volume, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);

    oscillator.onended = () => {
      try {
        oscillator.disconnect();
        gain.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  } catch {
    // Missing or blocked Web Audio support must never stop the popup.
  }
};
