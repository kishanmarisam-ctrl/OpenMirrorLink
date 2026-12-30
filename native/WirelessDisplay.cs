using System.Buffers.Binary;
using Windows.Graphics.DirectX;
using Windows.Graphics.Imaging;
using Windows.Media;
using Windows.Media.Miracast;
using Windows.Media.Playback;
using Windows.Storage.Streams;

// No AppListEntry, external player, desktop capture or system settings changes.
// MediaPlayer runs as a frame server. Only preview data goes to the parent pipe.
static class WirelessDisplay
{
    static readonly Stream Output = Console.OpenStandardOutput();
    static readonly object Gate = new();
    static readonly TaskCompletionSource<int> End = new(TaskCreationOptions.RunContinuationsAsynchronously);
    static MiracastReceiverConnection current;
    static TaskCompletionSource<bool> consent;
    static MediaPlayer player;
    static int serial, busy, limit, fps;
    static long last;
    static VideoFrame surface;

    static void Report(string line) => Console.Error.WriteLine(line);
    static void Fail(Exception e) {
        Report($"ERROR {e.HResult:X8}");
        End.TrySetResult(9);
    }

    public static async Task<int> Run(string action) {
        try {
            if (action == "firewall") {
                try { Console.WriteLine(Firewall()); }
                catch { Console.WriteLine("UNKNOWN"); }
                return 0;
            }
            if (action == "cast-probe") {
                // CI must also run on servers without the optional Miracast stack.
                return Windows.Foundation.Metadata.ApiInformation.IsTypePresent(
                    "Windows.Media.Miracast.MiracastReceiver") ? 0 : 3;
            }
            if (action != "cast-receive") return 1;
            limit = int.TryParse(Environment.GetEnvironmentVariable("ML_SIZE"), out var n)
                ? Math.Clamp(n, 640, 1920) : 1280;
            fps = Environment.GetEnvironmentVariable("ML_CREATOR") == "1" ? 24 : 30;
            return await Receive();
        } catch (Exception e) { Fail(e); return 9; }
    }

    // Read the active profiles and explicit inbound application rules only.
    // Rule scope, endpoint protection and admin policy may impose other limits.
    static string Firewall() {
        dynamic policy = Activator.CreateInstance(Type.GetTypeFromProgID("HNetCfg.FwPolicy2", true));
        int profiles = policy.CurrentProfileTypes;
        var exe = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "airplay", "uxplay.exe"));
        bool found = false;
        foreach (dynamic rule in policy.Rules) {
            if (!rule.Enabled || rule.Direction != 1 || (profiles & (int)rule.Profiles) == 0) continue;
            string path = rule.ApplicationName;
            if (string.IsNullOrEmpty(path) || !string.Equals(
                Environment.ExpandEnvironmentVariables(path.Trim('"')), exe, StringComparison.OrdinalIgnoreCase)) continue;
            if (rule.Action == 0) return "BLOCK";
            found = true;
        }
        if ((profiles & 3) == 0) return "PUBLIC";
        return found ? "RULE" : "CHECK";
    }

    static async Task<int> Receive() {
        var receiver = new MiracastReceiver();
        var status = await receiver.GetStatusAsync();
        if (status.WiFiStatus == MiracastReceiverWiFiStatus.MiracastNotSupported) return 2;
        if (status.ListeningStatus == MiracastReceiverListeningStatus.DisabledByPolicy) return 4;
        if (status.ListeningStatus == MiracastReceiverListeningStatus.Connected) return 5;
        var settings = await receiver.GetCurrentSettingsAsync();
        using var session = await receiver.CreateSessionAsync(null);
        session.AllowConnectionTakeover = false;
        session.MaxSimultaneousConnections = 1;
        session.ConnectionCreated += Connect;
        session.MediaSourceCreated += Source;
        session.Disconnected += (_,args) => {
            try { lock(Gate) if (args.Connection == current) Reset(); }
            catch (Exception e) { Fail(e); }
        };
        var result = await session.StartAsync();
        if (result.Status == MiracastReceiverSessionStartStatus.AccessDenied) return 4;
        if (result.Status == MiracastReceiverSessionStartStatus.MiracastNotSupported) return 2;
        if (result.Status != MiracastReceiverSessionStartStatus.Success) return 6;
        Report("READY " + Clean(settings.FriendlyName));
        _ = Task.Run(async () => {
            try {
                string line;
                while ((line = await Console.In.ReadLineAsync()) != null) {
                    lock(Gate) {
                        if (line == $"ALLOW {serial}") consent?.TrySetResult(true);
                        if (line == $"DENY {serial}") consent?.TrySetResult(false);
                    }
                }
                End.TrySetResult(0);
            } catch (Exception e) { Fail(e); }
        });
        int code = await End.Task;
        lock(Gate) Reset();
        return code;
    }

    static string Clean(string name) => new string((name ?? "").Where(c=>!char.IsControl(c)).Take(64).ToArray());

    static async void Connect(MiracastReceiverSession sender, MiracastReceiverConnectionCreatedEventArgs args) {
        var deferral = args.GetDeferral();
        try {
            var request = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            var link = args.Connection;
            lock(Gate) {
                if (current != null) {
                    link.Disconnect(MiracastReceiverDisconnectReason.ConnectionNotAccepted);
                    return;
                }
                current = link;
                consent = request;
                Report($"REQUEST {++serial} {Clean(args.Pin)}|{Clean(link.Transmitter.Name)}");
            }
            await Task.WhenAny(request.Task, Task.Delay(30000));
            lock(Gate) {
                if (consent != request) return;
                if (!request.Task.IsCompletedSuccessfully || !request.Task.Result) {
                    Reset();
                    link.Disconnect(MiracastReceiverDisconnectReason.ConnectionNotAccepted);
                } else {
                    consent = null;
                    Report("ACCEPTED");
                }
            }
        } catch (Exception e) { Fail(e); }
        finally { deferral.Complete(); }
    }

    static void Source(MiracastReceiverSession sender, MiracastReceiverMediaSourceCreatedEventArgs args) {
        var deferral = args.GetDeferral();
        try {
            lock(Gate) {
                if (current != args.Connection || consent != null) return;
                player?.Dispose();
                player = new MediaPlayer { IsMuted=true, IsVideoFrameServerEnabled=true, AutoPlay=false };
                player.MediaFailed += (p,e) => { if(p == player) End.TrySetResult(7); };
                player.VideoFrameAvailable += Frame;
                player.Source = args.MediaSource;
                player.Play();
            }
        } catch (Exception e) { Fail(e); }
        finally { deferral.Complete(); }
    }

    static void Reset() {
        current = null;
        consent?.TrySetResult(false);
        consent = null;
        var old = player;
        player = null;
        if (old != null) {
            old.VideoFrameAvailable -= Frame;
            old.Dispose();
        }
        Report("OFFLINE");
    }

    static async void Frame(MediaPlayer source, object _) {
        if (source != player || Environment.TickCount64 - last < 1000/fps ||
            Interlocked.Exchange(ref busy, 1) != 0) return;
        try {
            last = Environment.TickCount64;
            var w = (int)source.PlaybackSession.NaturalVideoWidth;
            var h = (int)source.PlaybackSession.NaturalVideoHeight;
            if (w < 1 || h < 1 || w > 8192 || h > 8192) return;
            double ratio = Math.Min(1.0, (double)limit / Math.Max(w,h));
            w = Math.Max(1,(int)(w*ratio));
            h = Math.Max(1,(int)(h*ratio));
            if (surface == null || surface.Direct3DSurface.Description.Width != w ||
                surface.Direct3DSurface.Description.Height != h) {
                surface?.Dispose();
                surface = VideoFrame.CreateAsDirect3D11SurfaceBacked(DirectXPixelFormat.B8G8R8A8UIntNormalized,w,h);
            }
            source.CopyFrameToVideoSurface(surface.Direct3DSurface);
            using var image = await SoftwareBitmap.CreateCopyFromSurfaceAsync(surface.Direct3DSurface, BitmapAlphaMode.Ignore);
            using var bytes = new InMemoryRandomAccessStream();
            var encoder = await BitmapEncoder.CreateAsync(BitmapEncoder.JpegEncoderId, bytes);
            encoder.SetSoftwareBitmap(image);
            await encoder.FlushAsync();
            if(bytes.Size > 16000000) return;
            using var reader = new DataReader(bytes.GetInputStreamAt(0));
            uint n = await reader.LoadAsync((uint)bytes.Size);
            if(n != bytes.Size || source != player) return;
            var data = new byte[n];
            reader.ReadBytes(data);
            var header = new byte[4];
            BinaryPrimitives.WriteUInt32BigEndian(header,n);
            await Output.WriteAsync(header);
            await Output.WriteAsync(data);
        } catch (Exception e) { if (source == player) Fail(e); }
        finally { Volatile.Write(ref busy, 0); }
    }
}
