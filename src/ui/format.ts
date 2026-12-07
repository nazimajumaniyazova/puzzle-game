const pad = (value: number): string => String(value).padStart(2, '0');

/** Play time as m:ss, or h:mm:ss from one hour; whole seconds, rounded down like a stopwatch. */
export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = pad(seconds % 60);
  return hours > 0 ? `${String(hours)}:${pad(minutes)}:${rest}` : `${String(minutes)}:${rest}`;
}
