import type { GameState } from '../core/index';

/**
 * True when tiles moved within the same game: a move, an undo or a redo. A click that changes
 * nothing, a pause or a new game is silent.
 */
export function isMove(prev: GameState, next: GameState): boolean {
  return next.board !== prev.board && next.start === prev.start;
}

// Each layer has a start and end frequency in Hz, a duration in seconds and a peak gain.
type Layer = readonly [OscillatorType, number, number, number, number];
const tactile = ['Tile slide', 'Muted key', 'Snap', 'Water drop', 'Paper flick'] as const;
type Tactile = (typeof tactile)[number];
export const DEFAULT_MOVE_SOUND = 'By tile color';
export const MOVE_SOUNDS = [
  DEFAULT_MOVE_SOUND,
  ...tactile,
  'Soft pop',
  'Wood',
  'Glass',
  'Marimba',
  'Original',
] as const;
export type MoveSound = (typeof MOVE_SOUNDS)[number];
type Effect = Exclude<MoveSound, typeof DEFAULT_MOVE_SOUND>;

/** The selected palette determines the sound, even when a tile turns green. */
export function resolveSound(choice: MoveSound, color: string): Effect {
  if (choice !== DEFAULT_MOVE_SOUND) return choice;
  if (color === 'Ocean') return 'Water drop';
  if (color === 'Rose') return 'Marimba';
  return 'Soft pop';
}

const layers: Record<Exclude<Effect, Tactile>, readonly Layer[]> = {
  'Soft pop': [['sine', 540, 145, 0.094, 0.21]],
  Wood: [
    ['sine', 410, 355, 0.085, 0.19],
    ['triangle', 968, 820, 0.031, 0.11],
    ['sine', 1890, 1580, 0.013, 0.055],
  ],
  Glass: [
    ['sine', 1046, 1046, 0.22, 0.082],
    ['sine', 1568, 1568, 0.136, 0.047],
    ['sine', 2780, 2780, 0.044, 0.018],
  ],
  Marimba: [
    ['sine', 330, 329, 0.26, 0.155],
    ['sine', 1319, 1316, 0.07, 0.065],
    ['sine', 2990, 2982, 0.027, 0.016],
  ],
  Original: [['triangle', 660, 440, 0.08, 0.2]],
};
const isTactile = (choice: MoveSound): choice is Tactile => tactile.some((name) => name === choice);

// Render the contact and release together. A fixed noise seed keeps the texture consistent.
function renderContact(context: AudioContext, choice: Tactile): AudioBuffer {
  const rate = 44100;
  const buffer = context.createBuffer(1, rate * 0.2, rate);
  const samples = buffer.getChannelData(0);
  let seed = 73;
  let low = 0;
  let mid = 0;
  const turn = 2 * Math.PI;
  const knock = (t: number, hz: number, decay: number): number =>
    t < 0 ? 0 : Math.sin(turn * hz * t) * Math.exp(-t / decay);
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    mid += 0.32 * (white - mid);
    low += 0.075 * (mid - low);
    const grain = mid - low;
    let value: number;
    switch (choice) {
      case 'Tile slide': {
        const hit = t - 0.074;
        value =
          hit < 0
            ? (0.16 * grain + 0.24 * low) * Math.sin((Math.PI * t) / 0.074) ** 2
            : 0.18 * knock(hit, 302, 0.013) +
              0.075 * knock(hit, 833, 0.005) +
              0.18 * grain * Math.exp(-hit / 0.006);
        break;
      }
      case 'Muted key':
        value =
          0.16 * knock(t, 196, 0.017) +
          0.075 * knock(t, 525, 0.008) +
          0.24 * low * Math.exp(-t / 0.016) +
          0.06 * knock(t - 0.031, 410, 0.007);
        break;
      case 'Snap':
        value =
          (0.27 * grain + 0.11 * Math.sin(turn * 1350 * t)) * Math.exp(-t / 0.004) +
          0.15 * knock(t - 0.014, 720, 0.009) +
          0.07 * knock(t - 0.014, 1940, 0.004);
        break;
      case 'Water drop':
        value =
          0.18 * Math.sin(turn * (488 * t + 3800 * t * t)) * Math.exp(-t / 0.026) +
          0.05 * knock(t - 0.039, 1175, 0.017);
        break;
      case 'Paper flick':
        value =
          grain *
            (0.22 * Math.exp(-(((t - 0.021) / 0.014) ** 2)) +
              0.13 * Math.exp(-(((t - 0.063) / 0.027) ** 2))) +
          0.055 * knock(t - 0.031, 660, 0.008);
        break;
    }
    samples[i] = value * Math.min(1, t / 0.0008, (samples.length - i - 1) / 200);
  }
  return buffer;
}

interface Sound {
  click(choice: Effect): boolean;
}
// Exponential ramps cannot reach zero.
const SILENT = 0.0001;

/**
 * The move click, made with Web Audio rather than a sound file (ADR-0006). Returns `undefined`
 * where Web Audio does not exist. The context is created on the first click, because browsers let
 * audio start only after a user gesture, and a move is one.
 */
export function createSound(): Sound | undefined {
  if (typeof AudioContext === 'undefined') return undefined;
  let context: AudioContext | undefined;
  const contacts = new Map<Tactile, AudioBuffer>();

  return {
    click(choice) {
      try {
        context ??= new AudioContext();
        if (context.state === 'suspended') context.resume().catch(() => undefined);
        const t = context.currentTime;
        if (isTactile(choice)) {
          const buffer = contacts.get(choice) ?? renderContact(context, choice);
          contacts.set(choice, buffer);
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          source.start(t);
          return true;
        }
        for (const [wave, start, end, duration, peak] of layers[choice]) {
          const attack = choice === 'Original' ? 0.005 : choice === 'Wood' ? 0.001 : 0.003;
          const tone = context.createOscillator();
          const volume = context.createGain();
          tone.type = wave;
          tone.frequency.setValueAtTime(start, t);
          tone.frequency.exponentialRampToValueAtTime(end, t + duration);
          volume.gain.setValueAtTime(SILENT, t);
          volume.gain.exponentialRampToValueAtTime(peak, t + attack);
          volume.gain.exponentialRampToValueAtTime(SILENT, t + duration);
          tone.connect(volume).connect(context.destination);
          tone.start(t);
          tone.stop(t + duration);
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}
