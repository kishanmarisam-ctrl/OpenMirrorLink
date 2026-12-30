#!/usr/bin/env bash
# Run in a UCRT64 shell with CMake, Ninja, pkg-config and the dependencies in CI.
set -euo pipefail
rev=026f9ba0a59d41002958e32f594c50d4be12c687
mkdir -p vendor/ux vendor/airplay
cd vendor/ux
test -f source.tar.gz || curl -fsSL --retry 3 "https://codeload.github.com/FDH2/UxPlay/tar.gz/$rev" -o source.tar.gz
echo '5e9827a8b425b81725869f86c1b21612ea2a6cacdcaee3ed424a4b791ee4e93b  source.tar.gz' | sha256sum -c -
tar -xf source.tar.gz --strip-components=1
cd ../..
python scripts/uxplay-patch.py
cd vendor/ux
cmake -B build -G Ninja -DUSE_MDNS=1 -DCMAKE_BUILD_TYPE=Release -DCMAKE_POLICY_VERSION_MINIMUM=3.5 "$@"
cmake --build build --parallel 3
cp build/uxplay.exe LICENSE ../airplay/
cp source.tar.gz ../airplay/UxPlay-source.tar.gz
cp ../../scripts/uxplay-{patch.py,pipe.h} ../airplay/
pacman -Q | grep "^mingw-w64-ucrt-x86_64-" > ../airplay/packages.txt
cd ../..
python scripts/collect.py
