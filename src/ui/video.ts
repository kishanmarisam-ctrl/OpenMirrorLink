import type { Frame } from "../shared/model";
export function avcCodec(b: Uint8Array) {
  for (let n = 0; n < Math.min(1024, b.length - 6); n++) {
    if (!b[n] && !b[n + 1] && b[n + 2] === 1 && (b[n + 3] & 31) === 7)
      return (
        "avc1." +
        Array.from(b.subarray(n + 4, n + 7), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("")
      );
  }
  return "avc1.42E01F";
}
type Picture = VideoFrame | ImageBitmap;
function dimensions(frame: Picture) {
  return "displayWidth" in frame
    ? [frame.displayWidth, frame.displayHeight]
    : [frame.width, frame.height];
}

// The preview may rotate or crop independently. A recording gets a fixed
// size and angle for its lifetime, even if the preview or encoder turns.
function paint(
  canvas: HTMLCanvasElement,
  frame: Picture,
  turn: number,
  crop: number,
  fixed = false,
) {
  const [width, height] = dimensions(frame);
  const w = crop && width > height ? Math.round(height * crop) : width;
  const dw = turn % 2 ? height : w,
    dh = turn % 2 ? w : height;
  if (!fixed && (canvas.width !== dw || canvas.height !== dh)) {
    canvas.width = dw;
    canvas.height = dh;
  }
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true })!;
  ctx.resetTransform();
  const scale = Math.min(canvas.width / dw, canvas.height / dh);
  if (fixed) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 2);
  ctx.scale(scale, scale);
  ctx.drawImage(
    frame,
    (width - w) / 2,
    0,
    w,
    height,
    -w / 2,
    -height / 2,
    w,
    height,
  );
  ctx.resetTransform();
}

export class Player {
  private decoder?: VideoDecoder;
  private gen = -1;
  private epoch = 0;
  private crop = 0;
  private turns = 0;
  private displayed?: Picture;
  private recording?: { canvas: HTMLCanvasElement; turn: number };
  private waiting = true;
  private frames = 0;
  private start = performance.now();
  private last = 0;
  private jpegBusy = false;
  private pending?: Frame;
  private software = false;
  private lastKey?: Frame;
  private codec = "";
  constructor(
    private canvas: HTMLCanvasElement,
    private stats: (fps: number, ms: number) => void,
    private error: (msg: string) => void,
    private changed: () => void,
  ) {}
  private resetDecoder() {
    if (this.decoder && this.decoder.state !== "closed") this.decoder.close();
    this.decoder = undefined;
    this.waiting = true;
    this.epoch++;
  }
  close() {
    this.resetDecoder();
    this.displayed?.close();
    this.displayed = undefined;
    this.lastKey = undefined;
    this.pending = undefined;
    this.jpegBusy = false;
    this.software = false;
    this.frames = 0;
    this.start = performance.now();
  }
  private failed = () => {
    this.resetDecoder();
    if (!this.software && this.lastKey) {
      this.software = true;
      this.feed(this.lastKey);
    } else this.error("Video decoding failed. Retry or use a lower quality.");
  };
  setCrop(ratio: number) {
    this.crop = ratio;
    this.redraw();
  }
  rotate(turns: number) {
    this.turns = turns;
    this.redraw();
  }
  private redraw() {
    if (this.displayed)
      paint(this.canvas, this.displayed, this.turns, this.crop);
  }
  snapshot(turn = 0) {
    if (!this.displayed) throw Error("Waiting for video");
    const canvas = document.createElement("canvas");
    paint(canvas, this.displayed, turn, 0);
    return canvas;
  }
  beginRecording(rotated: boolean) {
    const turn = rotated ? this.turns : 0;
    const canvas = this.snapshot(turn);
    this.recording = { canvas, turn };
    return canvas;
  }
  endRecording() {
    this.recording = undefined;
  }
  private show(frame: Picture, time: number) {
    this.displayed?.close();
    this.displayed = frame;
    this.redraw();
    if (this.recording)
      paint(this.recording.canvas, frame, this.recording.turn, 0, true);
    this.changed();
    const now = performance.now();
    this.frames++;
    if (now - this.start >= 900) {
      this.stats(
        Math.round((this.frames * 1000) / (now - this.start)),
        Math.max(0, Math.round(Date.now() - time)),
      );
      this.start = now;
      this.frames = 0;
    }
  }
  private async jpeg(f: Frame) {
    if (this.jpegBusy) {
      this.pending = f;
      return;
    }
    this.jpegBusy = true;
    const epoch = this.epoch;
    try {
      const frame = await createImageBitmap(
        new Blob([f.bytes as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }),
      );
      if (epoch !== this.epoch) {
        frame.close();
        return;
      }
      this.show(frame, f.time);
    } catch {
      if (epoch === this.epoch)
        this.error("Invalid wireless display frame. Retry.");
    } finally {
      if (epoch === this.epoch) {
        this.jpegBusy = false;
        const next = this.pending;
        this.pending = undefined;
        if (next) void this.jpeg(next);
      }
    }
  }
  feed(f: Frame) {
    if (f.generation !== this.gen) {
      this.close();
      this.gen = f.generation;
    }
    if (f.id === "@cast") {
      void this.jpeg(f);
      return;
    }
    if (this.decoder && this.decoder.decodeQueueSize > 12) this.resetDecoder();
    if (this.waiting && !f.key) return;
    if (f.key) {
      this.lastKey = f;
      const codec = avcCodec(f.bytes);
      if (this.codec && this.codec !== codec) this.resetDecoder();
      this.codec = codec;
    }
    try {
      if (!this.decoder) {
        const epoch = this.epoch;
        this.decoder = new VideoDecoder({
          error: () => {
            if (epoch === this.epoch) this.failed();
          },
          output: (frame) => {
            if (epoch !== this.epoch) {
              frame.close();
              return;
            }
            try {
              this.show(frame, frame.timestamp / 1000);
            } catch {
              this.failed();
            }
          },
        });
        this.decoder.configure({
          codec: this.codec,
          optimizeForLatency: true,
          hardwareAcceleration: this.software
            ? "prefer-software"
            : "no-preference",
        });
        this.error("");
      }
      this.waiting = false;
      this.last = Math.max(this.last + 1, f.time * 1000);
      this.decoder.decode(
        new EncodedVideoChunk({
          type: f.key ? "key" : "delta",
          timestamp: this.last,
          data: f.bytes as Uint8Array<ArrayBuffer>,
        }),
      );
    } catch {
      this.failed();
    }
  }
}
// Keep the window alive through MediaRecorder's final data event and the
// asynchronous disk write, even if the panel has already been removed.
function guardCapture(notice: (s: string) => void, stop?: () => void) {
  const finish = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = false;
    stop?.();
    notice("Saving captures… Close again when saving finishes.");
  };
  window.addEventListener("beforeunload", finish);
  return () => window.removeEventListener("beforeunload", finish);
}

export function screenshot(c: HTMLCanvasElement, notice: (s: string) => void) {
  const release = guardCapture(notice);
  c.toBlob(async (blob) => {
    try {
      if (blob) await save(blob, "png", notice);
      else notice("Screenshot unavailable. Try again after video resumes.");
    } finally {
      release();
    }
  });
}

async function save(
  blob: Blob,
  ext: "png" | "webm",
  notice: (s: string) => void,
) {
  try {
    const path = await window.mirror.save(
      ext,
      new Uint8Array(await blob.arrayBuffer()),
    );
    notice("Saved to " + path);
  } catch {
    notice("Save failed. Check disk space and folder permissions.");
  }
}
export function record(
  c: HTMLCanvasElement,
  notice: (s: string) => void,
  done: () => void,
) {
  const stream = c.captureStream(60);
  const closeTracks = () => stream.getTracks().forEach((t) => t.stop());
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp8",
      videoBitsPerSecond: 6000000,
    });
    const chunks: Blob[] = [];
    let size = 0;
    const stop = () => {
      if (recorder.state === "recording") recorder.stop();
    };
    recorder.ondataavailable = (e) => {
      chunks.push(e.data);
      size += e.data.size;
      if (size >= 240 * 1024 * 1024) stop();
    };
    recorder.start(1500);
    stream
      .getVideoTracks()
      .forEach((track) =>
        (track as CanvasCaptureMediaStreamTrack).requestFrame?.(),
      );
    const release = guardCapture(notice, stop);
    recorder.onstop = async () => {
      closeTracks();
      done();
      try {
        if (size) await save(new Blob(chunks), "webm", notice);
        else notice("No frames recorded. Start again when video resumes.");
      } finally {
        release();
      }
    };
    return recorder;
  } catch (err) {
    closeTracks();
    throw err;
  }
}
