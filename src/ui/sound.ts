import type { GameState } from '../core/index';

/**
 * True when tiles moved within the same game: a move, an undo or a redo. A click that changes
 * nothing, a pause or a new game is silent.
 */
export function isMove(prev: GameState, next: GameState): boolean {
  return next.board !== prev.board && next.start === prev.start;
}

interface Sound {
  /** Plays the move click; false if the browser refused, so the page can say sound is off. */
  click(): boolean;
}

// A short, soft knock: a triangle wave that falls in pitch and fades out fast (ADR-0006).
const PITCH_HZ = 660;
const END_PITCH_HZ = 440;
const ATTACK_S = 0.005;
const LENGTH_S = 0.08;
const VOLUME = 0.2;
// Exponential ramps cannot reach zero, so silence is this level.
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
    click() {
      try {
        context ??= new AudioContext();
        if (context.state === 'suspended') context.resume().catch(() => undefined);
        const t = context.currentTime;
        const tone = context.createOscillator();
        const volume = context.createGain();
        tone.type = 'triangle';
        tone.frequency.setValueAtTime(PITCH_HZ, t);
        tone.frequency.exponentialRampToValueAtTime(END_PITCH_HZ, t + LENGTH_S);
        volume.gain.setValueAtTime(SILENT, t);
        volume.gain.exponentialRampToValueAtTime(VOLUME, t + ATTACK_S);
        volume.gain.exponentialRampToValueAtTime(SILENT, t + LENGTH_S);
        tone.connect(volume).connect(context.destination);
        tone.start(t);
        tone.stop(t + LENGTH_S);
        return true;
      } catch {
        return false;
      }
    },
  };
}
