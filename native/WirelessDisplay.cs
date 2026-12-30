using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;
using Windows.Management.Deployment;

// Windows handles discovery, pairing, decoding and policy. Neither the package
// identity nor the window handle comes from the renderer.
static class WirelessDisplay
{
    const string Family = "Microsoft.PPIProjection_cw5n1h2txyewy";

    public static async Task<int> Run(string action)
    {
        try
        {
            if (action == "cast-open")
            {
                var manager = new PackageManager();
                foreach (var package in manager.FindPackagesForUser("", Family))
                {
                    if (package.IsResourcePackage || package.IsFramework) continue;
                    foreach (var entry in await package.GetAppListEntriesAsync())
                    {
                        if (await entry.LaunchAsync()) return 0;
                    }
                }
                return 2;
            }
            if (action != "cast-window") return 1;
            var matches = new List<IntPtr>();
            EnumWindows((hwnd, _) =>
            {
                if (IsWindowVisible(hwnd) && !IsIconic(hwnd) && IsReceiver(hwnd))
                    matches.Add(hwnd);
                return true;
            }, IntPtr.Zero);
            // Fail closed if more than one receiver window could be shared.
            if (matches.Count != 1) return 3;
            Console.WriteLine(matches[0].ToInt64());
            return 0;
        }
        catch { return 4; }
    }

    static bool IsReceiver(IntPtr hwnd)
    {
        GetWindowThreadProcessId(hwnd, out var pid);
        using var process = OpenProcess(0x1000, false, pid); // QUERY_LIMITED_INFORMATION
        if (process.IsInvalid) return false;
        if (ReceiverPackage(process)) return true;

        // On Windows versions with a separate UWP frame host, verify both
        // the system host and its visible, packaged CoreWindow child.
        if (ClassName(hwnd) != "ApplicationFrameWindow") return false;
        var path = new StringBuilder(1024);
        int length = path.Capacity;
        if (!QueryFullProcessImageName(process, 0, path, ref length) ||
            !string.Equals(path.ToString(), Path.Combine(Environment.SystemDirectory, "ApplicationFrameHost.exe"),
                StringComparison.OrdinalIgnoreCase)) return false;
        bool found = false;
        EnumChildWindows(hwnd, (child, _) =>
        {
            if (!IsWindowVisible(child) || ClassName(child) != "Windows.UI.Core.CoreWindow") return true;
            GetWindowThreadProcessId(child, out var owner);
            using var core = OpenProcess(0x1000, false, owner);
            found = !core.IsInvalid && ReceiverPackage(core);
            return !found;
        }, IntPtr.Zero);
        return found;
    }

    static bool ReceiverPackage(SafeProcessHandle process)
    {
        var name = new StringBuilder(256);
        int length = name.Capacity;
        return GetPackageFamilyName(process, ref length, name) == 0 && name.ToString() == Family;
    }

    static string ClassName(IntPtr hwnd)
    {
        var name = new StringBuilder(256);
        GetClassName(hwnd, name, name.Capacity);
        return name.ToString();
    }

    delegate bool Visit(IntPtr hwnd, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Visit callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    static extern int GetClassName(IntPtr hwnd, StringBuilder name, int length);
    [DllImport("kernel32.dll")] static extern SafeProcessHandle OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int GetPackageFamilyName(SafeProcessHandle process, ref int length, StringBuilder name);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern bool QueryFullProcessImageName(SafeProcessHandle process, int flags, StringBuilder path, ref int length);
}
