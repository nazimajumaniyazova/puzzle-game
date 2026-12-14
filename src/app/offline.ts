/** The part of a service worker registration this module uses (ADR-0009). */
export interface WorkerRegistration {
  /** A newer version, installed and waiting for the page to let it take over. */
  readonly waiting: { postMessage(message: unknown): void } | null;
  update(): Promise<unknown>;
}

/** The part of `navigator.serviceWorker` this module uses, so tests can pass a fake. */
export interface WorkerContainer {
  /** The worker that answers this page's requests; null on the first visit. */
  readonly controller: unknown;
  register(url: string): Promise<WorkerRegistration>;
  addEventListener(type: 'controllerchange', listener: () => void): void;
}

interface OfflineEnv {
  /** Undefined where the browser has no service workers, or in development. */
  readonly container: WorkerContainer | undefined;
  reload(): void;
}

export interface Offline {
  /** A new game has started and was saved: a waiting version may take over now. */
  newGame(): void;
  /** Asks the browser to look for a new version, for a page that stays open for days. */
  check(): void;
}

/**
 * Registers the service worker that keeps the game playable offline. A new version never
 * interrupts a game: it waits until the player starts a new game (or every tab of the game is
 * closed, which the browser handles itself), then the page reloads into it. Without service
 * workers the game simply needs the network, as before; nothing here throws.
 */
export function keepOffline(url: string, env: OfflineEnv): Offline {
  const { container } = env;
  const nothing = (): void => undefined;
  if (container === undefined) return { newGame: nothing, check: nothing };
  let registration: WorkerRegistration | undefined;
  // Set only when this page asked the new version to take over, so a first visit (where the
  // worker claims the page) and an update started by another tab do not reload this one.
  let updating = false;

  container.register(url).then(
    (registered) => {
      registration = registered;
    },
    // Refused (a private window, for example): the game works online.
    () => undefined,
  );
  container.addEventListener('controllerchange', () => {
    if (updating) env.reload();
  });

  return {
    newGame() {
      const waiting = registration?.waiting ?? null;
      if (waiting === null || container.controller === null) return;
      updating = true;
      waiting.postMessage('skip-waiting');
    },
    check() {
      // Offline the check fails; the next one will do.
      registration?.update().catch(() => undefined);
    },
  };
}
