import {
  useState,
  useEffect,
  useRef,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Camera,
  Video,
  Circle,
  Square,
  Maximize,
  RotateCw,
  ChevronLeft,
  PanelsTopLeft,
  Plus,
  Moon,
  Sun,
  Usb,
  Wifi,
  Cast,
  Airplay,
  X,
  Link2,
  Smartphone,
  Activity,
  MousePointer2,
  RefreshCw,
  Settings2,
  MonitorSmartphone,
  Unplug,
  ScanLine,
  ChevronRight,
  ShieldCheck,
  GripVertical,
  ExternalLink,
} from "lucide-react";
import { resources } from "../shared/resources";
import {
  mapPoint,
  type Device,
  type Quality,
  type Status,
  type Input,
  type Bridge,
  keycodes,
} from "../shared/model";
import { CastWizard, previewReceiver } from "./cast";
import { Player, screenshot, record } from "./video";
import "./app.css";
const api = window.mirror;
const ios = { id: "ios", name: "iPhone or iPad", state: "AirPlay" };
const message = (e: unknown) => String(e).replace(/^.*Error: /, "");
function Icon({
  title,
  children,
  action,
  disabled = false,
  active = false,
}: {
  title: string;
  children: ReactNode;
  action: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={"icon " + (active ? "on" : "")}
      disabled={disabled}
      onClick={action}
    >
      {children}
    </button>
  );
}
type PanelDevice = Device & { preview?: MediaStream };
type PanelProps = {
  device: PanelDevice;
  active: boolean;
  choose: () => void;
  remove: () => void;
  notice: (s: string) => void;
  settings: () => void;
  quality: Quality;
};
function Panel({
  device,
  active,
  choose,
  remove,
  notice,
  settings,
  quality,
}: PanelProps) {
  const { id, preview } = device,
    isIOS = id === "ios",
    monitor = quality === "creator";
  const panel = useRef<HTMLElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    gen = useRef(0),
    playerRef = useRef<Player | null>(null),
    pointer = useRef<number | null>(null);
  const [status, setStatus] = useState<Status>({
    id,
    generation: 0,
    mode: "Disconnected",
    detail: "Connecting…",
  });
  const [stats, setStats] = useState(""),
    [stalled, setStalled] = useState(false),
    [ready, setReady] = useState(false),
    [error, setError] = useState(""),
    [capturing, setCapturing] = useState(false),
    [trim, setTrim] = useState(false);
  const rec = useRef<MediaRecorder | null>(null);
  const send = (i: Input) => {
    if (!preview) api.input(id, gen.current, i);
  };
  const release = () => {
    pointer.current = null;
    send({ type: "release" });
  };
  const stopRecord = () => {
    if (rec.current?.state === "recording") rec.current.stop();
  };
  const live = ready && status.mode !== "Disconnected" && !error;
  const control = live && !preview && !monitor && status.mode !== "Mirroring";
  const connect = () => {
    if (preview) {
      settings();
      return Promise.resolve();
    }
    const start = api.start(id, quality);
    choose();
    return start;
  };
  useEffect(() => {
    let lastFrame = 0;
    const watch = monitor
      ? window.setInterval(() => {
          setStalled(lastFrame > 0 && performance.now() - lastFrame > 3000);
        }, 500)
      : undefined;
    if (preview) {
      setStats("");
      setReady(false);
      setStalled(false);
      setStatus({
        id,
        generation: 0,
        mode: "Mirroring",
        detail: "Wireless Display · View only · Stop casting on the phone",
      });
      const close = previewReceiver(
        preview,
        canvas.current!,
        (fps) => {
          lastFrame = performance.now();
          setReady(true);
          if (fps !== undefined) setStats(fps + " fps");
        },
        () => {
          stopRecord();
          setReady(false);
          lastFrame = 0;
          setStats("");
          setStalled(false);
          setStatus({
            id,
            generation: 0,
            mode: "Disconnected",
            detail: "Preview ended. Reopen Wireless Display and reconnect.",
          });
        },
      );
      return () => {
        clearInterval(watch);
        stopRecord();
        close();
      };
    }
    const player = new Player(
      canvas.current!,
      (fps, ms) => setStats(fps + " fps · " + ms + " ms"),
      setError,
      () => {
        lastFrame = performance.now();
        setReady(true);
      },
    );
    playerRef.current = player;
    const off = api.status((s) => {
      if (s.id !== id) return;
      if (gen.current !== s.generation || s.mode === "Disconnected") {
        setError("");
        player.close();
        setReady(false);
        setStats("");
        lastFrame = 0;
        setStalled(false);
        stopRecord();
        pointer.current = null;
        const c = canvas.current!;
        c.width = 0;
        c.height = 0;
      }
      gen.current = s.generation;
      setStatus(s);
    });
    const frames = api.frame((f) => {
      if (f.id === id && f.generation === gen.current) player.feed(f);
    });
    // Subscribe before starting. The receiver can send its PIN immediately.
    let mounted = true;
    void api.start(id, quality).catch((err) => {
      if (mounted) setStatus((s) => ({ ...s, detail: message(err) }));
    });
    const blur = () => release();
    window.addEventListener("blur", blur);
    return () => {
      mounted = false;
      clearInterval(watch);
      off();
      frames();
      player.close();
      stopRecord();
      window.removeEventListener("blur", blur);
    };
  }, [id, preview]);
  useEffect(() => {
    if (!active) pointer.current = null;
  }, [active]);
  function position(e: { clientX: number; clientY: number }, drag = false) {
    const c = canvas.current!;
    return mapPoint(
      e.clientX,
      e.clientY,
      c.getBoundingClientRect(),
      c.width,
      c.height,
      0,
      drag,
    );
  }
  const up = (e: PointerEvent) => {
    if (pointer.current !== e.pointerId) return;
    const p = position(e, true);
    if (p) send({ ...p, type: "up" });
    else release();
    pointer.current = null;
  };
  const toggleRecord = () => {
    if (capturing) {
      stopRecord();
      return;
    }
    try {
      rec.current = record(canvas.current!, notice, () => setCapturing(false));
      setCapturing(true);
    } catch {
      notice("Recording is unavailable on this system.");
    }
  };
  return (
    <section
      ref={panel}
      className={"panel " + (active ? "active" : "")}
      onPointerDownCapture={choose}
    >
      <div className="panelhead">
        <div>
          <strong>{device.name}</strong>
          <small title={status.detail}>
            {error ? "Decode error" : live ? status.mode : "Disconnected"}
          </small>
        </div>
        <span className="spacer" />
        <span
          className="metrics"
          title={
            preview
              ? "Window preview frames per second"
              : "Frames per second and local receive-to-draw time"
          }
        >
          {stalled ? "" : stats}
        </span>
        <Icon
          title="Full screen"
          action={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : panel.current?.requestFullscreen()
          }
        >
          <Maximize />
        </Icon>
        <Icon title={preview ? "Close preview" : "Disconnect"} action={remove}>
          <Unplug />
        </Icon>
      </div>
      <div className="stage">
        <canvas
          ref={canvas}
          tabIndex={0}
          aria-label={device.name + " screen"}
          className={live ? "visible" : ""}
          onPointerDown={(e) => {
            e.currentTarget.focus();
            choose();
            if (e.button !== 0 || !control || pointer.current !== null) return;
            const p = position(e);
            if (!p) return;
            pointer.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            send({ ...p, type: "down" });
          }}
          onPointerMove={(e) => {
            const drag = pointer.current === e.pointerId;
            if (!control || !active || (!drag && !isIOS)) return;
            const p = position(e, drag);
            if (p) send({ ...p, type: "move" });
          }}
          onLostPointerCapture={(e) => {
            if (pointer.current === e.pointerId) release();
          }}
          onPointerUp={up}
          onPointerCancel={release}
          onBlur={release}
          onWheel={(e) => {
            if (!control || !active) return;
            const p = position(e);
            if (p)
              send({
                ...p,
                type: "scroll",
                wheel: Math.max(-16, Math.min(16, -e.deltaY / 80)),
              });
          }}
          onKeyDown={(e) => {
            if (!active || !control || e.ctrlKey || e.altKey || e.metaKey)
              return;
            if (e.key === "Escape" && document.fullscreenElement) return;
            if (
              Object.hasOwn(keycodes, e.key) ||
              Array.from(e.key).length === 1
            ) {
              e.preventDefault();
              send({ type: "key", key: e.key });
            }
          }}
        />
        {live && stalled && (
          <div className="stalled" role="status">
            No new frames · Check the phone
          </div>
        )}
        {!live && (
          <div className="waiting">
            {isIOS ? <Airplay /> : <Smartphone />}
            <h3>{status.pin ? "MirrorLink" : device.name}</h3>
            <p>{error || status.detail}</p>
            {status.pin && (
              <>
                <small>AirPlay code</small>
                <b className="pin">{status.pin}</b>
              </>
            )}
            <button onClick={() => connect().catch((e) => notice(message(e)))}>
              <RefreshCw /> Reconnect
            </button>
          </div>
        )}
      </div>
      <div className="tools">
        {!preview && !isIOS && !monitor && (
          <>
            <Icon
              title="Back"
              disabled={!control}
              action={() => send({ type: "key", key: "Back" })}
            >
              <ChevronLeft />
            </Icon>
            <Icon
              title="Home"
              disabled={!control}
              action={() => send({ type: "key", key: "Home" })}
            >
              <Circle />
            </Icon>
            <Icon
              title="Recent apps"
              disabled={!control}
              action={() => send({ type: "key", key: "Recent" })}
            >
              <PanelsTopLeft />
            </Icon>
            <Icon
              title="Rotate device"
              disabled={!control}
              action={() => send({ type: "rotate" })}
            >
              <RotateCw />
            </Icon>
          </>
        )}
        {isIOS && (
          <>
            {!monitor && (
              <Icon title="Bluetooth pointer" action={settings}>
                <MousePointer2 />
              </Icon>
            )}
            <Icon
              title="Crop portrait padding (9:19.5)"
              active={trim}
              action={() => {
                playerRef.current?.setCrop(trim ? 0 : 9 / 19.5);
                setTrim(!trim);
                release();
              }}
            >
              <ScanLine />
            </Icon>
          </>
        )}
        {!preview && (isIOS || !monitor) && <i />}
        <Icon
          title="Screenshot"
          disabled={!live}
          action={() => screenshot(canvas.current!, notice)}
        >
          <Camera />
        </Icon>
        <Icon
          title={
            capturing
              ? "Stop recording"
              : monitor
                ? "Record silent preview on PC"
                : "Record video"
          }
          active={capturing}
          disabled={!live && !capturing}
          action={toggleRecord}
        >
          {capturing ? (
            <Square fill="currentColor" />
          ) : (
            <Circle color="#ff746f" fill="#ff746f" />
          )}
        </Icon>
      </div>
      <div className="detail" title={status.detail}>
        {status.detail}
      </div>
    </section>
  );
}
const tabs = ["Screen Cast", "Android USB", "AirPlay"];
function App() {
  const [light, setLight] = useState(localStorage.theme === "light"),
    [list, setList] = useState<Device[]>([]),
    [open, setOpen] = useState<PanelDevice[]>([]),
    [active, setActive] = useState(""),
    [dialog, setDialog] = useState(-1),
    [diag, setDiag] = useState("Scanning for devices…"),
    [creator, setCreator] = useState(false),
    [quality, setQuality] = useState<Quality>("balanced"),
    [toast, setToast] = useState(""),
    [split, setSplit] = useState(50);
  const [addr, setAddr] = useState(""),
    [code, setCode] = useState(""),
    [result, setResult] = useState(""),
    [ports, setPorts] = useState<Bridge[]>([]),
    [bridge, setBridge] = useState("native"),
    [sx, setSx] = useState(430),
    [sy, setSy] = useState(930);
  const timeout = useRef<number | undefined>(undefined),
    grid = useRef<HTMLDivElement>(null);
  function notice(text: string) {
    setToast(text);
    clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setToast(""), 5200);
  }
  async function scan() {
    try {
      const devices = await api.list();
      setList(devices);
      setDiag("ADB online · " + devices.length + " detected");
    } catch {
      setDiag("ADB unavailable · check installation");
      setList([]);
    }
  }
  useEffect(() => {
    void scan();
    const t = setInterval(scan, 4000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    setResult("");
    if (dialog === 3) void api.bridges().then(setPorts);
    if (dialog >= 0) {
      api.select("");
      document.addEventListener("keydown", escape);
    } else api.select(active);
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") setDialog(-1);
    }
    return () => document.removeEventListener("keydown", escape);
  }, [dialog, active]);
  function choose(id: string) {
    setActive(id);
    api.select(id);
  }
  function add(d: PanelDevice) {
    setDialog(-1);
    setOpen((old) =>
      old.some((v) => v.id === d.id)
        ? old.map((v) => (v.id === d.id && d.preview ? d : v))
        : [...old, d],
    );
    choose(d.id);
  }
  function remove(id: string) {
    if (id !== "@cast") void api.stop(id);
    setOpen((a) => a.filter((v) => v.id !== id));
    if (active === id) choose(open.find((v) => v.id !== id)?.id || "");
  }
  const devices = (
    <div className="devices">
      {list.map((d) => (
        <button
          key={d.id}
          onClick={() => add(d)}
          disabled={d.state !== "device"}
        >
          <Smartphone />
          <span>
            {d.name}
            <small>{d.state === "device" ? d.id : d.state}</small>
          </span>
          <ChevronRight />
        </button>
      ))}
    </div>
  );
  return (
    <main className={(light ? "light " : "") + (creator ? "creator" : "")}>
      <header>
        <div className="brand">
          <div>
            <Link2 />
          </div>
          MirrorLink
        </div>
        <span className="spacer" />
        <button
          aria-pressed={creator}
          className={creator ? "selected" : ""}
          title={
            open.length
              ? "Disconnect all panels to change mode"
              : "Monitor cameras while recording on the phones"
          }
          onClick={() => {
            if (open.length)
              notice("Disconnect all panels before changing Creator mode.");
            else setCreator(!creator);
          }}
        >
          <Video /> Creator mode
        </button>
        <button className="primary" onClick={() => setDialog(0)}>
          <Plus /> Add device
        </button>
        <Icon title="Stream settings" action={() => setDialog(4)}>
          <Settings2 />
        </Icon>
        <Icon
          title={light ? "Dark theme" : "Light theme"}
          action={() => {
            localStorage.theme = light ? "dark" : "light";
            setLight(!light);
          }}
        >
          {light ? <Moon /> : <Sun />}
        </Icon>
      </header>
      <div className="workspace">
        <aside>
          <label>
            Connected panels <b>{open.length}</b>
          </label>
          {open.map((d) => (
            <button
              className={"side " + (active === d.id ? "selected" : "")}
              key={d.id}
              onClick={() => choose(d.id)}
            >
              {d.id === "ios" ? <Airplay /> : <Smartphone />}
              <span>
                {d.name}
                <small>
                  {d.preview
                    ? "Wireless Display"
                    : d.id === "ios"
                      ? "AirPlay"
                      : d.id}
                </small>
              </span>
            </button>
          ))}
          {!open.length && <p>No open sessions</p>}
          <hr />
          <label>
            Available{" "}
            <Icon title="Refresh devices" action={scan}>
              <RefreshCw />
            </Icon>
          </label>
          {devices}
          <button className="side" onClick={() => setDialog(0)}>
            <Cast /> Screen Cast
          </button>
          <button className="side" onClick={() => setDialog(2)}>
            <Airplay /> AirPlay receiver
          </button>
          <span className="spacer" />
          <div className="diagnostic">
            <Activity size={15} />
            {diag}
          </div>
        </aside>
        {!open.length ? (
          <div className="empty">
            <div className="art">
              <MonitorSmartphone />
            </div>
            <h1>Connect your first device</h1>
            {creator ? (
              <p>
                Connect both phones, then record in each Camera app.
                <br />
                View only · Record on the phones
              </p>
            ) : (
              <p>
                Mirror a screen here, then add another device
                <br />
                to work side by side.
              </p>
            )}
            <div className="options">
              {[Cast, Usb, Airplay].map((I, n) => (
                <button key={n} onClick={() => setDialog(n)}>
                  <I />
                  <span>
                    {["Screen Cast", "USB cable", "AirPlay"][n]}
                    <small>{n === 2 ? "iPhone & iPad" : "Android"}</small>
                  </span>
                  <ChevronRight />
                </button>
              ))}
            </div>
            <div className="privacy">
              <ShieldCheck /> Screen and input stay on your local network
            </div>
          </div>
        ) : (
          <div className="grid" ref={grid}>
            {open.map((d, i) => (
              <div
                className="cell"
                key={d.id}
                style={{
                  flex: open.length === 2 ? (i === 0 ? split : 100 - split) : 1,
                }}
              >
                {i === 1 && open.length === 2 && (
                  <div
                    className="grip"
                    onPointerDown={(e) =>
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId))
                        return;
                      const r = grid.current!.getBoundingClientRect();
                      setSplit(
                        Math.min(
                          76,
                          Math.max(24, ((e.clientX - r.left) * 100) / r.width),
                        ),
                      );
                    }}
                  >
                    <GripVertical />
                  </div>
                )}
                <Panel
                  device={d}
                  active={active === d.id}
                  choose={() => choose(d.id)}
                  remove={() => remove(d.id)}
                  notice={notice}
                  settings={() => {
                    if (document.fullscreenElement)
                      void document.exitFullscreen();
                    setDialog(d.preview ? 0 : 3);
                  }}
                  quality={creator ? "creator" : quality}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      {dialog >= 0 && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDialog(-1);
          }}
        >
          <article role="dialog" aria-modal="true">
            <div className="row">
              <h2>
                {dialog === 4
                  ? "Stream settings"
                  : dialog === 3
                    ? "iOS pointer control"
                    : "Add device"}
              </h2>
              <span className="spacer" />
              <Icon title="Close" action={() => setDialog(-1)}>
                <X />
              </Icon>
            </div>
            {(dialog < 3 || dialog === 5) && (
              <nav>
                {tabs.map((name, i) => (
                  <button
                    key={i}
                    className={
                      (dialog === 5 ? 1 : dialog) === i ? "selected" : ""
                    }
                    onClick={() => setDialog(i)}
                  >
                    {name}
                  </button>
                ))}
              </nav>
            )}
            {dialog === 0 && (
              <CastWizard
                attach={(preview) =>
                  add({
                    id: "@cast",
                    name: "Android Screen Cast",
                    state: "Mirroring",
                    preview,
                  })
                }
              />
            )}
            {dialog === 1 && (
              <>
                <p>
                  Enable USB debugging under Developer options. Connect your
                  phone with a data cable, unlock it and approve this computer.
                </p>
                {devices}
                <p>{diag}</p>
                <button onClick={scan}>
                  <RefreshCw /> Scan again
                </button>
                <button onClick={() => setDialog(5)}>
                  <Wifi /> Advanced · ADB over Wi-Fi
                </button>
              </>
            )}
            {dialog === 5 && (
              <>
                <button onClick={() => setDialog(1)}>
                  <ChevronLeft /> Android USB
                </button>
                <p>
                  For wireless ADB control, enable Wireless debugging on Android
                  11+. Use the pairing port and six-digit code first. Then enter
                  the debugging port and leave the code blank.
                </p>
                <label>Local address and port</label>
                <input
                  value={addr}
                  onChange={(e) => setAddr(e.target.value)}
                  placeholder="192.168.1.5:37101"
                />
                <label>Pairing code (first connection only)</label>
                <input
                  type="password"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={6}
                />
                <button
                  className="primary"
                  onClick={async () => {
                    try {
                      setResult(await api.connect(addr, code || undefined));
                      setCode("");
                      void scan();
                    } catch (e) {
                      setResult(message(e));
                    }
                  }}
                >
                  {code ? "Pair" : "Connect"}
                </button>
                {devices}
              </>
            )}
            {dialog === 2 && (
              <>
                <p>
                  Use the same trusted Wi-Fi network. Allow UxPlay on private
                  networks, then choose MirrorLink in Control Center → Screen
                  Mirroring. Enter the code shown in the panel.
                </p>
                {!creator && (
                  <p>
                    For optional input, enable AssistiveTouch and open the
                    pointer tool after connecting.
                  </p>
                )}
                <button className="primary" onClick={() => add(ios)}>
                  <Airplay /> Start receiver
                </button>
              </>
            )}
            {dialog === 3 && (
              <>
                <p>
                  Enable AssistiveTouch. Choose a Bluetooth adapter or a flashed
                  ESP32, then pair from the mirrored phone. Only connect the
                  intended phone. Input goes to the paired device.
                </p>
                <select
                  value={bridge}
                  onChange={(e) => setBridge(e.target.value)}
                >
                  {ports.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <p>
                  Relative movement can drift. Set travel from the top left to
                  the opposite edge. Increase a value if the cursor falls short.
                  Recalibrate after rotation.
                </p>
                <div className="row">
                  <div>
                    Horizontal
                    <input
                      type="number"
                      min={100}
                      max={3000}
                      value={sx}
                      onChange={(e) => setSx(+e.target.value)}
                    />
                  </div>
                  <div>
                    Vertical
                    <input
                      type="number"
                      min={100}
                      max={3000}
                      value={sy}
                      onChange={(e) => setSy(+e.target.value)}
                    />
                  </div>
                </div>
                <div className="row">
                  {[bridge, ""].map((id) => (
                    <button
                      key={id}
                      className={id ? "primary" : ""}
                      onClick={() =>
                        api
                          .bridge(id, { x: sx, y: sy })
                          .then(() => setDialog(-1))
                          .catch((e) => setResult(message(e)))
                      }
                    >
                      {id ? "Enable pointer" : "Disconnect HID"}
                    </button>
                  ))}
                </div>
              </>
            )}
            {dialog === 4 && (
              <>
                {creator ? (
                  <p>
                    Creator mode requests a 960 px, 24 fps preview. Start and
                    stop recording on each phone. Check that the preview still
                    moves after recording starts. Some camera apps hide video
                    during mirroring.
                  </p>
                ) : (
                  <p>
                    Applies to new and reconnected ADB and AirPlay sessions. The
                    sender and display determine actual frame rate.
                  </p>
                )}
                {!creator && (
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as Quality)}
                  >
                    <option value="economy">Economy · 1024 px / 30 fps</option>
                    <option value="balanced">
                      Balanced · 1600 px / 45 fps
                    </option>
                    <option value="high">High · 1920 px / 60 fps</option>
                  </select>
                )}
                <p>
                  Panel timing measures local receipt to draw. Screenshots and
                  recordings go to MirrorLink in Pictures and Videos. Recordings
                  stop at about 240 MB.
                </p>
                <p>{diag}</p>
                <nav className="resources" aria-label="MirrorLink resources">
                  {(["privacy", "support"] as const).map((id) => (
                    <a
                      key={id}
                      href={resources[id].url}
                      rel="noopener noreferrer"
                      title="Open in default browser"
                      onClick={(event) => {
                        event.preventDefault();
                        setResult("");
                        void api
                          .openResource(id)
                          .catch(() =>
                            setResult(
                              "Could not open the default browser. Visit the OpenMirrorLink README on GitHub for these links.",
                            ),
                          );
                      }}
                    >
                      {resources[id].label}{" "}
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  ))}
                </nav>
              </>
            )}
            {result && <p role="status">{result}</p>}
          </article>
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
