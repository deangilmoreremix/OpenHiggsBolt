#!/usr/bin/env python3
"""Writes src/voiceSeconds.json: the length in seconds of every voiceover in public/voice (needs ffprobe).
The reel builder uses it to place each voiceover inside its clip. Run after adding or replacing a voiceover."""
import glob, json, os, subprocess
d = {}
for f in sorted(glob.glob('public/voice/*.mp3')):
    s = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip()
    d[os.path.basename(f)[:-4]] = round(float(s), 2)
json.dump(d, open('src/voiceSeconds.json', 'w'), indent=1)
print(len(d), 'voiceovers, longest', max(d.values()), 's')
