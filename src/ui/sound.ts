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
export const MOVE_SOUNDS = ['Soft pop', 'Wood', 'Glass', 'Marimba', 'Original'] as const;
export type MoveSound = (typeof MOVE_SOUNDS)[number];
export const DEFAULT_MOVE_SOUND: MoveSound = 'Soft pop';
const layers: Record<MoveSound, readonly Layer[]> = {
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
interface Sound {
  click(choice: MoveSound): boolean;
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

  return {
    click(choice) {
      try {
        context ??= new AudioContext();
        if (context.state === 'suspended') context.resume().catch(() => undefined);
        const t = context.currentTime;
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
