#!/usr/bin/env bash
# Regenerates the stand-in media in scripts/e2e-outreach/assets (a 3 s test-pattern webm with a tone, and a 64x64 PNG used as every "website picture").
cd "$(dirname "$0")" && mkdir -p assets && cd assets || exit 1
ffmpeg -loglevel error -y -f lavfi -i testsrc2=size=640x360:rate=15:duration=3 -f lavfi -i sine=frequency=440:duration=3 -c:v libvpx -b:v 400k -c:a libvorbis -shortest v.webm
python3 - <<'PY'
import struct, zlib
w = h = 64
raw = b''.join(b'\x00' + bytes([200, 60, 40, 255]) * w for _ in range(h))
def ch(t, d): c = struct.pack('>I', len(d)) + t + d; return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
open('logo.png', 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b''))
PY
