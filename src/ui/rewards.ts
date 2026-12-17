import type { Records } from '../core/index';
import { utcDay } from '../core/index';
let total = 0;
const read = (key: string) => {
  try {
    return localStorage.getItem('slider-' + key);
  } catch {
    return null;
  }
};
function save(key: string, value: string) {
  try {
    localStorage.setItem('slider-' + key, value);
  } catch {
    /* storage is optional */
  }
}
export function track(records: Records, day?: string): void {
  total = 0;
  for (const sizes of Object.values(records))
    for (const stats of Object.values(sizes)) total += stats?.solved ?? 0;
  if (day && day === utcDay(Date.now()) && day !== read('day')) {
    const n = read('day') === utcDay(Date.now() - 86400000) ? Number(read('streak')) + 1 : 1;
    save('streak', String(n));
    save('day', day);
  }
}

export function progress(): string {
  const last = read('day');
  const days =
    last === utcDay(Date.now()) || last === utcDay(Date.now() - 86400000)
      ? Number(read('streak'))
      : 0;
  return String(total) + ' solved · ' + String(days) + '-day daily streak';
}
export function accent(choice?: string): string {
  if (choice) save('color', choice);
  const current = document.documentElement.dataset['color'];
  if (!choice && current) return current;
  const value = choice ?? read('color') ?? 'Violet';
  document.documentElement.dataset['color'] = value;
  return value;
}
