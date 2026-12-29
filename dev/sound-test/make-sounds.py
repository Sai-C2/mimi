"""Makes the sounds of the test page. Run here: python3 make-sounds.py (needs numpy and ffmpeg)."""
import json, shutil, subprocess, re
import numpy as np
P, R = '../../public/', '../../content/source/recordings/'
WORDS = {'raisu': 'pair/ra-na-3/a/f1', 'obaasan': 'pair/long-1/b/held', 'naka': 'word/w024/tm', 'chiisai': 'word/w032/kw', 'koohii': 'word/w057/s1'}
m = json.load(open(P + 'audio-manifest.json'))['items']
def read(f, r=44100): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ar', str(r), '-ac', '1', '-'], capture_output=True, check=True).stdout, '<f4').copy()
def write(x, f, r, rate): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(r), '-ac', '1', '-i', '-', '-b:a', rate, f], input=x.astype('<f4').tobytes(), check=True)
def loud(f): return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', subprocess.run(['ffmpeg', '-hide_banner', '-i', f, '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr)[-1])
def rate(f): return subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=bit_rate', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout.strip()
def edges(x, r):
    on = np.flatnonzero(np.abs(x) > .01 * np.abs(x).max()); return on[0] / r, (len(x) - 1 - on[-1]) / r
items = {}
for w, i in WORDS.items():
    shutil.copy(P + m[i]['file'], f'a/{w}.mp3'); items[i] = {**m[i], 'file': f'a/{w}.mp3'}
json.dump({'items': items}, open('audio-manifest.json', 'w'), indent=1)
for w, f in (('chiisai', 'w032-kw.aac'), ('naka', 'w024-tm.mp3')):
    x, clip = read(R + f), read(f'a/{w}.mp3'); (a, b), (c, d) = edges(x, 44100), edges(clip, 44100)
    pad = lambda s: np.zeros(int(s * 44100)); x = np.concatenate([pad(c), x[int(a * 44100):len(x) - int(b * 44100)], pad(d)])
    out = f'a/{w}-original.mp3'; write(x, '/tmp/o.wav', 44100, '192k'); x *= 10 ** ((loud(f'a/{w}.mp3') - loud('/tmp/o.wav')) / 20)
    print(w, 'peak', round(float(np.abs(x).max()), 2)); x = np.where(np.abs(x) > .8, np.sign(x) * (.8 + .19 * np.tanh((np.abs(x) - .8) / .19)), x)
    write(x, out, 44100, '192k'); print(w, loud(f'a/{w}.mp3'), loud(out))
for w in ('raisu', 'chiisai'):
    x = read(f'a/{w}.mp3', 24000)
    for t in (.2, .33, .46): x[int(t * 24000):int((t + .045) * 24000)] = 0
    write(x, f'a/{w}-broken.mp3', 24000, rate(f'a/{w}.mp3'))
