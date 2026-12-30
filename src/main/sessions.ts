import {
  validInput,
  type Quality,
  type Status,
  type Frame,
  type Input,
} from "../shared/model";
export type Sink = {
  frame: (bytes: Buffer, key: boolean) => void;
  status: (
    mode: Status["mode"],
    detail: string,
    pin?: string,
    request?: number,
  ) => void;
  restart: (detail: string, manual?: boolean) => void;
  reset: () => void;
};
export type Transport = {
  respond?: (request: number, allow: boolean) => void;
  input: (i: Input) => void;
  close: () => void;
};
export type Factory = (id: string, q: Quality, sink: Sink) => Transport;
type Session = {
  generation: number;
  transport?: Transport;
  quality: Quality;
  timer?: NodeJS.Timeout;
  tries: number;
  since: number;
  mode: Status["mode"];
  live: boolean;
};
export class Sessions {
  private items = new Map<string, Session>();
  private active = "";
  private seq = 0;
  constructor(
    private open: Factory,
    private state: (s: Status) => void,
    private video: (f: Frame) => void,
    private delay = 1200,
  ) {}
  async start(
    id: string,
    quality: Quality,
    authorize?: () => Promise<boolean>,
  ) {
    this.stop(id);
    const s: Session = {
      generation: 0,
      quality,
      tries: 0,
      since: 0,
      mode: "Disconnected",
      live: false,
    };
    this.items.set(id, s);
    // Register before discovery so stop, reload or a newer start can retire it.
    if (authorize) {
      try {
        const allowed = await authorize();
        if (this.items.get(id) !== s) return;
        if (!allowed) throw Error("Authorize the device first");
      } catch (err) {
        if (this.items.get(id) !== s) return;
        this.stop(id);
        throw err;
      }
    }
    this.run(id, s);
  }
  private run(id: string, s: Session) {
    let retired = false;
    const current = () => !retired && this.items.get(id) === s && !s.timer;
    const reset = () => {
      if (!current()) return;
      s.transport?.input({ type: "release" });
      s.generation = ++this.seq;
      s.live = false;
    };
    const status: Sink["status"] = (mode, detail, pin, request) => {
      if (!current()) return;
      if (mode === "Disconnected" && s.live) reset();
      if (s.quality === "creator" && mode !== "Disconnected") {
        mode = "Mirroring";
        detail = "View only · Record on the phone";
      }
      s.mode = mode;
      this.state({ id, generation: s.generation, mode, detail, pin, request });
    };
    const restart = (detail: string, manual = false) => {
      if (!current()) return;
      reset();
      if (manual || s.tries >= 4) {
        status("Disconnected", detail);
        retired = true;
        s.transport?.close();
        s.transport = undefined;
        return;
      }
      status("Disconnected", detail + " · retrying");
      retired = true;
      s.timer = setTimeout(
        () => {
          s.timer = undefined;
          this.run(id, s);
        },
        Math.min(15000, this.delay * 2 ** Math.min(4, s.tries++)),
      );
      s.transport?.close();
      s.transport = undefined;
    };
    reset();
    status("Disconnected", "Connecting…");
    try {
      const transport = this.open(id, s.quality, {
        reset,
        status,
        restart,
        frame: (bytes, key) => {
          if (!current() || (!s.live && !key)) return;
          if (!s.live) s.since = Date.now();
          s.live = true;
          if (Date.now() - s.since >= 10000) s.tries = 0;
          this.video({
            id,
            generation: s.generation,
            bytes,
            key,
            time: Date.now(),
          });
        },
      });
      if (current()) s.transport = transport;
      else transport.close();
    } catch (err) {
      restart(
        err instanceof Error && err.message.startsWith("No active AirPlay")
          ? err.message
          : "Check installed components",
        true,
      );
    }
  }
  castResponse(generation: number, request: number, allow: boolean) {
    const s = this.items.get("@cast");
    if (
      s?.generation === generation &&
      typeof allow === "boolean" &&
      Number.isSafeInteger(request)
    )
      s.transport?.respond?.(request, allow);
  }
  inputGeneration(id: string) {
    const s = this.items.get(id);
    return s?.live && s.quality !== "creator" && s.mode !== "Disconnected"
      ? s.generation
      : undefined;
  }
  select(id: string) {
    if (this.active === id) return;
    this.release();
    this.active = this.items.has(id) ? id : "";
  }
  release() {
    this.items.get(this.active)?.transport?.input({ type: "release" });
  }
  input(id: string, generation: number, event: Input) {
    const s = this.items.get(id);
    if (
      !s ||
      this.active !== id ||
      s.generation !== generation ||
      !s.live ||
      s.timer ||
      !validInput(event) ||
      !["Direct Control", "Pointer Control"].includes(s.mode)
    )
      return;
    s.transport?.input(event);
  }
  stop(id: string) {
    const s = this.items.get(id);
    if (!s) return;
    if (this.active === id) this.select("");
    this.items.delete(id);
    clearTimeout(s.timer);
    s.transport?.close();
  }
  close() {
    for (const id of this.items.keys()) this.stop(id);
  }
}
