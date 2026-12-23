#!/usr/bin/env bash
# Run in a UCRT64 shell with CMake, Ninja, pkg-config and the dependencies in CI.
set -euo pipefail
rev=026f9ba0a59d41002958e32f594c50d4be12c687
mkdir -p vendor/ux vendor/airplay
cd vendor/ux
test -f source.tar.gz || curl -fsSL --retry 3 "https://codeload.github.com/FDH2/UxPlay/tar.gz/$rev" -o source.tar.gz
echo '5e9827a8b425b81725869f86c1b21612ea2a6cacdcaee3ed424a4b791ee4e93b  source.tar.gz' | sha256sum -c -
tar -xf source.tar.gz --strip-components=1
# This build only forwards H.264 RTP. Audio and local video rendering are disabled.
sed -i 's/"app", "libav", "playback", "autodetect", "videoparsersbad"/"app", "rtp", "udp", "coreelements", "videoparsersbad"/' renderers/audio_renderer.c
sed -i '/^    open_connections--;$/a\    if (open_connections == 0) { puts("ML_DISCONNECT"); fflush(stdout); }' uxplay.cpp
cmake -B build -G Ninja -DUSE_MDNS=1 -DCMAKE_BUILD_TYPE=Release -DCMAKE_POLICY_VERSION_MINIMUM=3.5 "$@"
cmake --build build --parallel 3
cp build/uxplay.exe LICENSE ../airplay/
cp source.tar.gz ../airplay/UxPlay-source.tar.gz
pacman -Q | grep "^mingw-w64-ucrt-x86_64-" > ../airplay/packages.txt
cd ../..
python scripts/collect.py
