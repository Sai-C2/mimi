"""Chooses the cleanest take of every single word and writes tools/voice/takes.json.

The engine says a lone word in about half a second, and in some takes the voice cracks inside a vowel. The owner heard that on 2026-12-28:
of the first 200 recordings, the two words the owner named were the 2nd and 3rd worst by the measure below.
For each word this makes takes at calmer speeds and slightly different pitches in the same voice and keeps the one with
1. the fewest breaks: inside vowels, the pitch falling to a creak, the vibration getting lost, or the loudness caving in, and then
2. the clearest tone (Praat's harmonics-to-noise ratio).
It compares takes. It does not say that a person will like the sound.
Entries that also have "sig", "p808" and "plc" were picked earlier that day by speech quality models for phone calls and had no break worth a new take.

Needs the engine (VOICEVOX_URL, several addresses separated by commas).
  pip install praat-parselmouth numpy
  npx tsx -e 'import("./content/source/voices.ts").then((m) => console.log(JSON.stringify(m.VOICES)))' | python tools/voice/takes.py w024 w072
  npm run voice
Without names it does all words.
"""
import io, itertools, json, os, pathlib, sys, urllib.parse, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import parselmouth

HERE = pathlib.Path(__file__).parent
RATE, FRAME = 24000, 256 / 24000
PLAN = list(itertools.product((0.88, 0.82, 0.76), (-0.03, 0.0, 0.03, 0.06)))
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


def best(word):
    style, melody, notation = word
    q = json.loads(post("audio_query", {"text": "あ", "speaker": style}))
    q["accent_phrases"] = json.loads(post("accent_phrases", {"text": notation, "speaker": style, "is_kana": "true"}))
    q.update(intonationScale=melody, prePhonemeLength=0.12, postPhonemeLength=0.2, outputSamplingRate=RATE, outputStereo=False)
    made = {}
    for speed, pitch in PLAN:
        take = {**q, "speedScale": speed, "pitchScale": pitch}
        x = say(take, style)
        made[speed, pitch] = (breaks(x, take), clear(x))
    # Differences in breaks that nobody would hear are left to the tone.
    speed, pitch = min(made, key=lambda k: (round(made[k][0] * 2) / 2 if made[k][0] > 0.3 else 0, -made[k][1]))
    return {"speed": speed, "pitch": pitch, "score": {"breaks": round(made[speed, pitch][0], 2), "hnr": round(made[speed, pitch][1], 2)}}


if __name__ == "__main__":
    voices, wanted, file = json.loads(sys.stdin.read()), set(sys.argv[1:]), HERE / "takes.json"
    items = {k: v for k, v in json.loads((HERE / "lock.json").read_text())["items"].items() if k.startswith("word/") and (not wanted or k.split("/")[1] in wanted)}
    with ThreadPoolExecutor(4) as pool:
        new = dict(zip(items, pool.map(best, [(voices[v["voice"]]["style"], voices[v["voice"]]["melody"], v["notation"]) for v in items.values()])))
    out = {**json.loads(file.read_text()), **new}
    file.write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in out.items()) + "\n}\n")
