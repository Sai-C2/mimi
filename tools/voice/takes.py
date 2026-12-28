"""Chooses the cleanest take of single words, and of the sentences of voice f1, and writes tools/voice/takes.json.

The engine says a lone word in about half a second, and in some takes the voice cracks inside a vowel. The owner heard that on 2026-12-28:
of the first 200 recordings, the two words the owner named were the 2nd and 3rd worst by the measure below.
For each clip this makes takes at a few speeds and slightly different pitches in the same voice and keeps the one with
1. the fewest breaks: inside vowels, the pitch falling to a creak, the vibration getting lost, or the loudness caving in, and then
2. the clearest tone (Praat's harmonics-to-noise ratio).
It compares takes. It does not say that a person will like the sound.
Entries that also have "sig", "p808" and "plc" were picked earlier that day by speech quality models for phone calls and had no break worth a new take.

Needs the engine (VOICEVOX_URL, several addresses separated by commas).
  pip install praat-parselmouth numpy
  npx tsx -e 'import("./content/source/voices.ts").then((m) => console.log(JSON.stringify(m.VOICES)))' | python tools/voice/takes.py w024 f1
  npm run voice
Names are words, voices or whole ids. Without names it does everything.
"""
import io, itertools, json, os, pathlib, sys, urllib.parse, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import parselmouth

HERE = pathlib.Path(__file__).parent
RATE, FRAME = 24000, 256 / 24000
# The owner wants a lively voice, so f1 is never made much slower or lower. The men's words were chosen before that, from 0.70 to 0.88 and -0.03 to 0.06.
PLAN = {"word": list(itertools.product((0.94, 0.9, 0.86, 0.82), (0.0, 0.015, 0.03))), "sentence": list(itertools.product((1.0, 0.96, 0.92), (-0.02, 0.0, 0.02)))}
# Where every take still breaks, a lower voice or a calmer melody is tried too.
RESCUE = {"word": list(itertools.product((1.0, 0.94, 0.88, 0.82, 0.76), (-0.03, 0.0, 0.03))), "sentence": list(itertools.product((1.0, 0.96, 0.92), (-0.03, 0.0)))}
CALMER = (1.0, 0.87, 0.77)  # parts of the voice's own melody
SENTENCES = ("example", "say", "line", "slow", "gap", "gram")
SLOW = 0.75  # as in tools/content/sentences.ts
ENGINES = itertools.cycle(os.environ.get("VOICEVOX_URL", "http://127.0.0.1:50021").split(","))
direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def post(path, query, body=None):
    data = b"" if body is None else json.dumps(body).encode()
    request = urllib.request.Request(f"{next(ENGINES)}/{path}?{urllib.parse.urlencode(query)}", data=data, headers={"Content-Type": "application/json"})
    return direct.open(request, timeout=120).read()


def say(query, style):
    w = wave.open(io.BytesIO(post("synthesis", {"speaker": style, "enable_interrogative_upspeak": "false"}, query)))
    return np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768.0


def vowels(query):
    """Start and end of every stretch of vowels, in seconds. Neighbouring vowels count as one."""
    frames = lambda seconds: round(seconds / query["speedScale"] / FRAME)
    at, out = frames(query["prePhonemeLength"]), []
    for mora in (m for p in query["accent_phrases"] for m in p["moras"]):
        before = frames(mora["consonant_length"]) if mora["consonant"] else 0
        at += before
        end = at + frames(mora["vowel_length"])
        if mora["vowel"] in "aiueoN":
            if out and not before and out[-1][1] == at:
                out[-1][1] = end
            else:
                out.append([at, end])
        at = end
    return [(a * FRAME, b * FRAME) for a, b in out]


def breaks(x, query):
    """0 is a voice that never breaks. 1 is about what a careful listener starts to notice."""
    pitch = parselmouth.Sound(x, RATE).to_pitch_ac(0.005, 60, pitch_ceiling=600, octave_cost=0.02)
    hz, t = pitch.selected_array["frequency"], pitch.xs()
    level = np.array([10 * np.log10((x[max(0, int((s - 0.006) * RATE)) : int((s + 0.006) * RATE)] ** 2).mean() + 1e-9) for s in t])
    usual, creak, lost, hollow = np.median(hz[hz > 0]) if (hz > 0).any() else 200, 0, 0, 0.0
    for a, b in vowels(query):
        inside = np.flatnonzero((t > a + 0.02) & (t < b - 0.01) & (level > level.max() - 20))
        creak += 5 * int(((hz[inside] > 0) & (hz[inside] < usual * 0.6)).sum())
        lost += 5 * int((hz[inside] == 0).sum())
        for i in inside:
            left, right = level[max(i - 9, inside[0]) : i], level[i + 1 : min(i + 10, inside[-1] + 1)]
            if len(left) and len(right):
                hollow = max(hollow, min(left.max(), right.max()) - level[i])
    return creak / 10 + lost / 20 + max(0, hollow - 1.5)


def clear(x):
    h = parselmouth.Sound(x, RATE).to_harmonicity_ac(0.01, 75, 0.01, 3.0).values[0]
    return float(np.median(h[h > -50]))


def best(item):
    style, melody, notation, kind = item
    q = json.loads(post("audio_query", {"text": "あ", "speaker": style}))
    q["accent_phrases"] = json.loads(post("accent_phrases", {"text": notation, "speaker": style, "is_kana": "true"}))
    q.update(intonationScale=melody, prePhonemeLength=0.12, postPhonemeLength=0.2, outputSamplingRate=RATE, outputStereo=False)
    made, group = {}, "word" if kind == "word" else "sentence"

    def attempt(speed, pitch, calm):
        take = {**q, "speedScale": speed * (SLOW if kind == "slow" else 1), "pitchScale": pitch, "intonationScale": round(melody * calm, 2)}
        x = say(take, style)
        made[speed, pitch, calm] = (float(breaks(x, take)), clear(x))

    # Differences in breaks that nobody would hear are left to the liveliness and then to the tone.
    order = lambda k: (round(made[k][0] * 2) / 2 if made[k][0] > 0.3 else 0, -k[2], -made[k][1])
    for speed, pitch in PLAN[group]:
        attempt(speed, pitch, 1.0)
    if min(made.values())[0] > (0.3 if kind == "word" else 1):
        for calm in CALMER:
            for speed, pitch in RESCUE[group]:
                if (speed, pitch, calm) not in made:
                    attempt(speed, pitch, calm)
            if min(made.values())[0] <= 0.3:
                break
    speed, pitch, calm = key = min(made, key=order)
    return {"speed": speed, "pitch": pitch, **({"melody": round(melody * calm, 2)} if calm < 1 else {}), "score": {"breaks": round(made[key][0], 2), "hnr": round(made[key][1], 2)}}


if __name__ == "__main__":
    voices, wanted, file = json.loads(sys.stdin.read()), set(sys.argv[1:]), HERE / "takes.json"
    items = {k: v for k, v in json.loads((HERE / "lock.json").read_text())["items"].items() if (k.startswith("word/") or (k.split("/")[0] in SENTENCES and v["voice"] == "f1")) and (not wanted or wanted & {k, k.split("/")[1], v["voice"]})}
    with ThreadPoolExecutor(4) as pool:
        new = dict(zip(items, pool.map(best, [(voices[v["voice"]]["style"], voices[v["voice"]]["melody"], v["notation"], k.split("/")[0]) for k, v in items.items()])))
    out = {**json.loads(file.read_text()), **new}
    file.write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in out.items()) + "\n}\n")
