"""Chooses the smoothest take of every single word and writes tools/voice/takes.json.

The engine says a lone word in about half a second, and some come out rough or broken. The owner heard that on 2026-12-28.
For each word this makes takes at two calmer speeds and four slightly different pitches in the same voice, scores them, and keeps the best.
A word whose best take is still weak gets twelve more.
Scores: DNSMOS (speech quality) and PLCMOS (breaks and drop-outs), both made for phone calls, and Praat's harmonics-to-noise ratio.
They only compare takes of the same word. They do not say that a person will like the sound.

Needs the engine (VOICEVOX_URL, several addresses separated by commas).
  pip install speechmos praat-parselmouth scipy numpy onnxruntime
  npx tsx -e 'import("./content/source/voices.ts").then((m) => console.log(JSON.stringify(m.VOICES)))' | python tools/voice/takes.py
  npm run voice
"""
import functools, io, itertools, json, os, pathlib, sys, urllib.parse, urllib.request, wave
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import onnxruntime as ort
import parselmouth
from scipy.signal import resample_poly

_open, _one = ort.InferenceSession, ort.SessionOptions()
_one.intra_op_num_threads = 1
ort.InferenceSession = functools.lru_cache(None)(lambda path, *a, **k: _open(path, _one))  # speechmos loads its models anew for every call
from speechmos import dnsmos, plcmos  # noqa: E402

HERE = pathlib.Path(__file__).parent
RATE = 24000
FIRST = list(itertools.product((0.82, 0.76), (-0.03, 0.0, 0.03, 0.06)))
MORE = list(itertools.product((0.82, 0.76, 0.7), (-0.045, -0.015, 0.015, 0.045)))
ENGINES = itertools.cycle(os.environ.get("VOICEVOX_URL", "http://127.0.0.1:50021").split(","))
direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def post(path, query, body=None):
    data = b"" if body is None else json.dumps(body).encode()
    request = urllib.request.Request(f"{next(ENGINES)}/{path}?{urllib.parse.urlencode(query)}", data=data, headers={"Content-Type": "application/json"})
    return direct.open(request, timeout=120).read()


def say(query, style):
    w = wave.open(io.BytesIO(post("synthesis", {"speaker": style, "enable_interrogative_upspeak": "false"}, query)))
    return np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768.0


def scores(x):
    y = resample_poly(x, 2, 3)
    loud = np.flatnonzero(abs(y) > abs(y).max() * 0.01)
    y = y[max(0, loud[0] - 800) : loud[-1] + 1600] / abs(y).max() * 0.7
    y = np.concatenate([np.zeros(3200), y, np.zeros(4800)]).astype(np.float32)
    d = dnsmos.run(np.tile(y, -(-144160 // len(y)))[:144160], 16000)
    h = parselmouth.Sound(x, RATE).to_harmonicity_ac(0.01, 75, 0.01, 3.0).values[0]
    return {"sig": float(d["sig_mos"]), "p808": float(d["p808_mos"]), "plc": float(plcmos.run(np.tile(y, 3), 16000)["plcmos"]), "hnr": float(np.median(h[h > -50]))}


def total(s):
    """Each part counts about the same: the divisors are their spread over the hundred test words."""
    return s["sig"] / 0.36 + s["p808"] / 0.37 + s["plc"] / 0.6 + s["hnr"] / 3


def takes(word):
    style, melody, notation = word
    q = json.loads(post("audio_query", {"text": "あ", "speaker": style}))
    q["accent_phrases"] = json.loads(post("accent_phrases", {"text": notation, "speaker": style, "is_kana": "true"}))
    q.update(intonationScale=melody, prePhonemeLength=0.12, postPhonemeLength=0.2, outputSamplingRate=RATE, outputStereo=False)
    was = scores(say({**q, "speedScale": 1.0}, style))
    attempt = lambda plan: {(s, p): scores(say({**q, "speedScale": s, "pitchScale": p}, style)) for s, p in plan}
    made = attempt(FIRST)
    best = max(made, key=lambda k: total(made[k]))
    if total(made[best]) < 25 or made[best]["plc"] < 2.8:
        made |= attempt(MORE)
        best = max(made, key=lambda k: total(made[k]))
    short = lambda s: {k: round(v, 2) for k, v in s.items()}
    return {"speed": best[0], "pitch": best[1], "score": short(made[best]), "before": short(was)}


if __name__ == "__main__":
    voices = json.loads(sys.stdin.read())
    items = {k: v for k, v in json.loads((HERE / "lock.json").read_text())["items"].items() if k.startswith("word/")}
    with ThreadPoolExecutor(4) as pool:
        out = dict(zip(items, pool.map(takes, [(voices[v["voice"]]["style"], voices[v["voice"]]["melody"], v["notation"]) for v in items.values()])))
    (HERE / "takes.json").write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in out.items()) + "\n}\n")
