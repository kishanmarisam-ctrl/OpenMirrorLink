"""Copy just the transitive PE imports of the AirPlay receiver and selected plugins."""
from pathlib import Path
import os, shutil, subprocess, re
src=Path(os.environ.get("UCRT_ROOT","C:/msys64/ucrt64"))
dst=Path("vendor/airplay")
libs={file.name.lower():file for file in (src/"bin").glob("*.dll")}
pending=[dst/"uxplay.exe"]
(src/"lib/gstreamer-1.0").stat()
(dst/"plugins").mkdir(exist_ok=True)
for name in "app rtp udp coreelements videoparsersbad".split():
    plug=next((src/"lib/gstreamer-1.0").glob("*gst"+name+".dll"))
    pending.append(Path(shutil.copy(plug,dst/"plugins")))
while pending:
    output=subprocess.check_output(["objdump","-p",pending.pop()]).decode(errors="replace")
    for dll in re.findall(r"DLL Name: (\S+)",output):
        file=libs.get(dll.lower())
        if file and not (dst/file.name).exists():
            pending.append(Path(shutil.copy(file,dst)))
for name in "gstreamer gst-plugins-base gst-plugins-bad gst-plugins-bad-libs gst-plugins-good openssl libplist glib2 libffi pcre2 gettext-runtime libiconv libwinpthread zlib orc gcc-libs libunwind".split():
    folder=src/"share/licenses"/name
    if folder.is_dir():shutil.copytree(folder,dst/"licenses"/name,dirs_exist_ok=True)
