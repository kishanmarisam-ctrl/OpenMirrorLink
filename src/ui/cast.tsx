import { useEffect, useRef, useState } from "react";
import { Cast, PanelsTopLeft } from "lucide-react";
import type { CastAction } from "../shared/model";

export function CastWizard({
  attach,
}: {
  attach: (stream: MediaStream) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState("");
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function run(action: CastAction) {
    if (busy) return;
    setInfo("");
    setBusy(true);
    try {
      await window.mirror.cast(action);
      if (!mounted.current) return;
      if (action === "preview") {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        if (mounted.current) attach(stream);
        else stopPreview(stream);
      } else if (action === "launch") {
        setInfo(
          "After the phone appears in Wireless Display, return here to preview it.",
        );
      }
    } catch {
      if (!mounted.current) return;
      setInfo(
        action === "preview"
          ? "Keep one Wireless Display window open and unminimized, then retry. If preview is blocked, watch in Wireless Display."
          : action === "launch"
            ? "Could not open Wireless Display. Add it in Optional features, then launch it from Projecting to this PC or Windows Start."
            : "Open Windows Settings and search for Wireless Display.",
      );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <div className="cast-guide">
      <p>
        Mirror an Android screen over Wi-Fi using Miracast. No developer options
        required.
      </p>
      <button className="primary" disabled={busy} onClick={() => run("launch")}>
        <Cast /> Open Wireless Display
      </button>
      <div className="cast-steps">
        <p>
          <strong>Samsung</strong> · Swipe down twice and tap <b>Smart View</b>.
        </p>
        <p>
          <strong>iQOO</strong> · Search Settings for <b>Smart Mirroring</b> or{" "}
          <b>Screen mirroring</b>. Some models use <b>Cast</b>.
        </p>
        <p>
          Choose the PC name shown in Wireless Display. Confirm on both devices
          if prompted.
        </p>
      </div>
      <button disabled={busy} onClick={() => run("preview")}>
        <PanelsTopLeft /> Show in MirrorLink
      </button>
      <p>
        Preview only the Wireless Display window. Keep it open. To end the cast,
        disconnect on the phone.
      </p>
      {info && <p role="status">{info}</p>}
      <details>
        <summary>PC missing or Wireless Display unavailable?</summary>
        <p>
          Turn on Wi-Fi on both devices. Add the Wireless Display feature in
          Windows and check projection settings. Both devices must support
          Miracast. Google Cast alone is incompatible.
        </p>
        <div className="row">
          <button disabled={busy} onClick={() => run("features")}>
            Optional features
          </button>
          <button disabled={busy} onClick={() => run("projection")}>
            Projection settings
          </button>
        </div>
      </details>
    </div>
  );
}

function stopPreview(stream: MediaStream) {
  for (const track of stream.getTracks()) track.stop();
}

// Capture the verified receiver window only. Its own connection prompts and
// idle screen may be visible even when no phone is currently projecting.
export function previewReceiver(
  stream: MediaStream,
  canvas: HTMLCanvasElement,
  frame: (fps?: number) => void,
  ended: () => void,
) {
  const video = document.createElement("video");
  const track = stream.getVideoTracks()[0];
  let closed = false,
    token = 0,
    frames = 0,
    start = performance.now();
  function close() {
    if (closed) return;
    closed = true;
    video.cancelVideoFrameCallback(token);
    track?.removeEventListener("ended", finish);
    video.onerror = null;
    video.srcObject = null;
    stopPreview(stream);
    canvas.width = canvas.height = 0;
  }
  function finish() {
    if (closed) return;
    ended();
    close();
  }
  function draw(now: number) {
    if (closed) return;
    const { videoWidth: w, videoHeight: h } = video;
    if (w && h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      canvas.getContext("2d", { alpha: false })!.drawImage(video, 0, 0, w, h);
      if (++frames && now - start >= 1000) {
        frame(Math.round((1000 * frames) / (now - start)));
        start = now;
        frames = 0;
      } else frame();
    }
    token = video.requestVideoFrameCallback(draw);
  }
  if (track?.readyState !== "live") {
    finish();
    return close;
  }
  track.addEventListener("ended", finish);
  video.muted = true;
  video.onerror = finish;
  video.srcObject = stream;
  token = video.requestVideoFrameCallback(draw);
  void video.play().catch(finish);
  return close;
}
