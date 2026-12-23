"""Copy only transitive PE imports and required plugins into the AirPlay runtime."""
import os
import re
import shutil
import subprocess
from pathlib import Path

src = Path(os.environ.get("UCRT_ROOT", "C:/msys64/ucrt64"))
dst = Path("vendor/airplay")
libs = {file.name.lower(): file for file in (src / "bin").glob("*.dll")}
pending = [dst / "uxplay.exe"]
plugins = src / "lib/gstreamer-1.0"
(dst / "plugins").mkdir(exist_ok=True)
for name in "app rtp udp coreelements videoparsersbad".split():
    plug = next(plugins.glob(f"*gst{name}.dll"))
    pending.append(Path(shutil.copy(plug, dst / "plugins")))

while pending:
    output = subprocess.check_output(["objdump", "-p", pending.pop()]).decode(
        errors="replace"
    )
    for dll in re.findall(r"DLL Name: (\S+)", output):
        file = libs.get(dll.lower())
        if file and not (dst / file.name).exists():
            pending.append(Path(shutil.copy(file, dst)))

for name in (
    "gstreamer gst-plugins-base gst-plugins-bad gst-plugins-bad-libs "
    "gst-plugins-good openssl libplist glib2 libffi pcre2 gettext-runtime "
    "libiconv libwinpthread zlib orc gcc-libs libunwind libgcc libstdc++"
).split():
    folder = src / "share/licenses" / name
    if folder.is_dir():
        shutil.copytree(folder, dst / "licenses" / name, dirs_exist_ok=True)
