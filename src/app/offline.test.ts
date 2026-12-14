import { describe, expect, it, vi } from 'vitest';

import type { WorkerContainer, WorkerRegistration } from './offline';
import { keepOffline } from './offline';

/** A stand-in for navigator.serviceWorker: the test decides what the browser has installed. */
class FakeContainer implements WorkerContainer {
  controller: object | null = {};
  readonly registered: string[] = [];
  readonly sent: unknown[] = [];
  readonly registration: { waiting: WorkerRegistration['waiting']; update: () => Promise<void> };
  private readonly listeners: (() => void)[] = [];

  constructor(private readonly refuse = false) {
    this.registration = { waiting: null, update: vi.fn(() => Promise.resolve()) };
  }

  register(url: string): Promise<WorkerRegistration> {
    this.registered.push(url);
    return this.refuse ? Promise.reject(new Error('refused')) : Promise.resolve(this.registration);
  }

  addEventListener(_type: 'controllerchange', listener: () => void): void {
    this.listeners.push(listener);
  }

  /** A new worker finished installing and waits for the page to let it take over. */
  install(): void {
    this.registration.waiting = { postMessage: (message) => this.sent.push(message) };
  }

  changeController(): void {
    for (const listener of this.listeners) listener();
  }
}

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe('keepOffline', () => {
  it('registers the service worker', () => {
    const container = new FakeContainer();
    keepOffline('https://example.test/puzzle-game/sw.js', { container, reload: vi.fn() });
    expect(container.registered).toEqual(['https://example.test/puzzle-game/sw.js']);
  });

  it('lets a waiting version take over when a new game starts, then reloads', async () => {
    const container = new FakeContainer();
    const reload = vi.fn();
    const offline = keepOffline('sw.js', { container, reload });
    await settle();
    container.install();

    offline.newGame();
    expect(container.sent).toEqual(['skip-waiting']);
    expect(reload).not.toHaveBeenCalled();
    container.changeController();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does nothing at a new game when no new version waits', async () => {
    const container = new FakeContainer();
    const reload = vi.fn();
    const offline = keepOffline('sw.js', { container, reload });
    await settle();

    offline.newGame();
    expect(container.sent).toEqual([]);
  });

  it('does not reload when the first worker takes control of the page', async () => {
    // On the first visit nothing controls the page; the worker claims it once it is ready.
    const container = new FakeContainer();
    container.controller = null;
    const reload = vi.fn();
    const offline = keepOffline('sw.js', { container, reload });
    await settle();
    container.install();

    offline.newGame();
    container.changeController();
    expect(container.sent).toEqual([]);
    expect(reload).not.toHaveBeenCalled();
  });

  it('does not reload when another tab let the new version take over', async () => {
    const container = new FakeContainer();
    const reload = vi.fn();
    keepOffline('sw.js', { container, reload });
    await settle();

    container.changeController();
    expect(reload).not.toHaveBeenCalled();
  });

  it('checks for a new version on request and ignores a failed check', async () => {
    const container = new FakeContainer();
    const offline = keepOffline('sw.js', { container, reload: vi.fn() });
    await settle();
    container.registration.update = vi.fn(() => Promise.reject(new Error('offline')));

    offline.check();
    await settle();
    expect(container.registration.update).toHaveBeenCalledOnce();
  });

  it('keeps working online when the browser refuses the worker', async () => {
    const container = new FakeContainer(true);
    const offline = keepOffline('sw.js', { container, reload: vi.fn() });
    await settle();

    expect(() => {
      offline.newGame();
      offline.check();
    }).not.toThrow();
  });

  it('does nothing in a browser without service workers', () => {
    const offline = keepOffline('sw.js', { container: undefined, reload: vi.fn() });
    expect(() => {
      offline.newGame();
      offline.check();
    }).not.toThrow();
  });
});
