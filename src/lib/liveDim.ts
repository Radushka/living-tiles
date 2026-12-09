import { getBackend } from "./ha.svelte";

/**
 * Sends brightness to a light while the user is still sliding.
 * Only one command is in flight at a time; while it runs, newer values replace
 * each other, and the latest one is sent when the light answers. This keeps
 * Zigbee and Hue lights from being flooded, but the light still follows the finger.
 */
export function createLiveDimmer(entityId: string) {
  let inFlight = false;
  let pending: number | null = null;
  let lastSent: number | null = null;

  async function send(value: number) {
    inFlight = true;
    lastSent = value;
    const ha = getBackend();
    try {
      await (value === 0
        ? ha.callService("light", "turn_off", { entity_id: entityId })
        : ha.callService("light", "turn_on", { entity_id: entityId, brightness_pct: value, transition: 0.2 }));
    } finally {
      inFlight = false;
      if (pending !== null && pending !== lastSent) {
        const next = pending;
        pending = null;
        await send(next);
      } else {
        pending = null;
      }
    }
  }

  return {
    /** Call on every move. */
    set(value: number) {
      if (inFlight) pending = value;
      else if (value !== lastSent) void send(value);
    },
    /** Call on release so the final value always lands. */
    async finish(value: number) {
      if (inFlight) pending = value;
      else if (value !== lastSent) await send(value);
      lastSent = null;
    },
  };
}

/**
 * Sends a value while the user is still sliding, like createLiveDimmer, for any device:
 * one command in flight at a time, and the latest value wins.
 */
export function createLiveSender(send: (value: number) => Promise<unknown>) {
  let inFlight = false;
  let pending: number | null = null;
  let lastSent: number | null = null;

  async function run(value: number) {
    inFlight = true;
    lastSent = value;
    try {
      await send(value);
    } catch {
      /* the next value, or the release, tries again */
    } finally {
      inFlight = false;
      const next = pending;
      pending = null;
      if (next !== null && next !== lastSent) await run(next);
    }
  }

  return {
    set(value: number) {
      if (inFlight) pending = value;
      else if (value !== lastSent) void run(value);
    },
  };
}

/**
 * The TV remote dims a light in steps of 10 % (left and right while OK is held). Each step shows at once through
 * show(value); show(null) hands the bar back to Home Assistant's state once the presses stop.
 */
export function createRemoteDimmer(entityId: () => string, show: (value: number | null) => void) {
  let dimmer: ReturnType<typeof createLiveDimmer> | null = null;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  return (e: Event, from: number) => {
    const by = (e as CustomEvent<number>).detail;
    const value = Math.min(100, Math.max(0, (by > 0 && from < 10 ? 0 : from) + by * 10));
    dimmer ??= createLiveDimmer(entityId());
    dimmer.set(value);
    show(value);
    clearTimeout(quiet);
    quiet = setTimeout(() => {
      void dimmer?.finish(value);
      setTimeout(() => show(null), 800);
    }, 1200);
  };
}
