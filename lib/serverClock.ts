/**
 * An estimate of the SERVER's time while a student is offline. The server's deadline stays the authority: this only
 * keeps the on-screen countdown honest between syncs.
 * It can't be gamed by changing the computer's clock: elapsed time never goes backwards (it also follows a clock that
 * can't be turned back, because it is the larger of a steady in-page timer and the wall-clock difference).
 */
export interface ClockAnchor {
  serverMs: number; // the server's time at the last sync
  wallMs: number; // this computer's clock at that same moment
}

export class ServerClock {
  private anchor: ClockAnchor;
  private baseElapsed: number;
  private perf0: number;

  constructor(anchor: ClockAnchor) {
    this.anchor = anchor;
    this.baseElapsed = Math.max(0, Date.now() - anchor.wallMs); // time that passed while the page was closed/reloading
    this.perf0 = performance.now();
  }

  now(): number {
    const steady = this.baseElapsed + (performance.now() - this.perf0);
    const wall = Math.max(0, Date.now() - this.anchor.wallMs);
    return this.anchor.serverMs + Math.max(steady, wall);
  }

  resync(serverMs: number) {
    this.anchor = { serverMs, wallMs: Date.now() };
    this.baseElapsed = 0;
    this.perf0 = performance.now();
  }

  toJSON(): ClockAnchor {
    return { serverMs: this.now(), wallMs: Date.now() };
  }
}
