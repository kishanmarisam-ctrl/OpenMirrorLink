"""Merge PlatformIO output into one ESP32 image, flashed at 0x0."""
import os
import subprocess
import sys
from pathlib import Path

packages = Path(os.getenv("PLATFORMIO_CORE_DIR", Path.home() / ".platformio")) / "packages"
firmware = Path(".pio/build/esp32dev")
out = Path("out/MirrorLink-ESP32.bin")
out.parent.mkdir(exist_ok=True)
subprocess.run(
    [
        sys.executable, packages / "tool-esptoolpy/esptool.py",
        "--chip", "esp32", "merge_bin", "-o", out,
        "0x1000", firmware / "bootloader.bin",
        "0x8000", firmware / "partitions.bin",
        "0xe000", packages / "framework-arduinoespressif32/tools/partitions/boot_app0.bin",
        "0x10000", firmware / "firmware.bin",
    ],
    check=True,
)
