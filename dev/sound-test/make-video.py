"""One video to just play: twelve numbered sounds, each heard twice. python3 make-video.py <out.mp4> <folder for frames> <pair recordings...>"""
import json, subprocess, sys, re
import numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT, TMP, REAL = sys.argv[1], sys.argv[2], sys.argv[3:]
R, P = 48000, '/home/user/mimi/public/'
m = json.load(open(P + 'audio-manifest.json'))['items']
app = lambda i: P + m[i]['file']
# old = VOICEVOX pair clip from the app, app = other clip from the app, real = person, not yet in the app, broken = real gaps cut in
LIST = [('real', 'denki', REAL[0]), ('old', 'raisu', app('pair/ra-na-3/a/f1')), ('app', 'chiisai', app('word/w032/kw')), ('old', 'kanji', app('pair/nasal-2/b/m1')),
        ('broken', 'chiisai', app('word/w032/kw')), ('real', 'inu', REAL[1]), ('old', 'denki', app('pair/voicing-1/b/held')), ('app', 'naka', app('word/w024/tm')),
        ('real', 'heiya', REAL[2]), ('old', 'obaasan', app('pair/long-1/b/f2')), ('app', 'koohii', app('word/w057/s1')), ('old', 'hana', app('pair/ra-na-1/b/m2'))]
def read(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ar', str(R), '-ac', '1', '-'], capture_output=True, check=True).stdout, '<f4').astype(float)
def loud(x):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-af', 'apad=pad_dur=1,ebur128', '-f', 'null', '-'], input=x.astype('<f4').tobytes(), capture_output=True).stderr.decode()
    return float(re.findall(r'I:\s+(-?[\d.]+) LUFS', e)[-1])
gap = lambda s: np.zeros(int(s * R))
font = lambda n: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', n)
def card(name, big, small, size):
    im = Image.new('RGB', (1080, 1080), '#14594b'); d = ImageDraw.Draw(im)
    d.text((540, 480), big, font=font(size), fill='#fffefa', anchor='mm', align='center', spacing=24); d.text((540, 960), small, font=font(40), fill='#cfe3da', anchor='mm'); im.save(f'{TMP}/{name}.png')
card('0', 'Write down the\nnumbers that\nsound choppy', '12 sounds, each one twice', 88)
sound, cards = [gap(3)], [('0', 3.0)]
for n, (kind, w, f) in enumerate(LIST, 1):
    x = read(f); on = np.flatnonzero(np.abs(x) > .004 * np.abs(x).max()); x = x[max(0, on[0] - R // 20):on[-1] + R // 12]
    k = min(480, len(x) // 4); x[:k] *= np.linspace(0, 1, k); x[-k:] *= np.linspace(1, 0, k)
    if kind == 'broken':
        s = on[0] - max(0, on[0] - R // 20)
        for t in (.12, .27, .42): x[s + int(t * R):s + int((t + .045) * R)] = 0
    x *= min(10 ** ((-20 - loud(x)) / 20), .89 / np.abs(x).max())
    s = np.concatenate([gap(.7), x, gap(.8), x, gap(1.1)]); sound.append(s); cards.append((str(n), len(s) / R)); card(str(n), str(n), 'of 12', 460)
    print(n, kind, w, round(len(x) / R, 2), 's', round(loud(x), 1), 'LUFS, peak', round(np.abs(x).max(), 2))
card('end', 'Done', 'Send me the choppy numbers', 160); sound.append(gap(3)); cards.append(('end', 3.0))
a = np.concatenate(sound).astype('<f4'); open(f'{TMP}/list.txt', 'w').write(''.join(f"file '{TMP}/{n}.png'\nduration {d:.4f}\n" for n, d in cards) + f"file '{TMP}/end.png'\n")
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', f'{TMP}/list.txt', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '20',
                '-c:a', 'aac', '-b:a', '256k', '-t', f'{len(a) / R:.3f}', '-movflags', '+faststart', OUT], input=a.tobytes(), check=True)
