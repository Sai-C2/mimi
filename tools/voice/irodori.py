"""
Makes the sentences with Irodori-TTS v5 Small (https://github.com/Aratako/Irodori-TTS, MIT) and keeps the chosen takes in content/source/speech.
Only needed when a sentence is new or changed. It runs on an ordinary computer, about 4 seconds of work for a short sentence on 4 cores.

  npx tsx tools/content/sentences.ts > items.json
  python tools/voice/irodori.py make items.json takes/ [--n 1] [--seed 1000] [--only line/d1/0,…]   writes takes/<id>.<seed>.wav for every sound that is missing
  python tools/voice/listen.py jobs.json heard.json                                               measures the takes listed in jobs.json
  python tools/voice/irodori.py keep items.json takes/ chosen.json                                chosen.json: {"line/d1/0": {"file": "….wav", "asks": [[0.1, 1.4]]}}

Needs the repository of Irodori-TTS on PYTHONPATH, its weights in $IRODORI, and ffmpeg.
A voice is fixed by its sample in content/source/speech/voices. The samples were made by the same model from a written description, so no real person is imitated.
"""
import json, os, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[2] / "content/source/speech"
STYLE = "Cheerful and friendly, speaking naturally with crisp articulation."
STEPS = 24
"""Half precision and 24 steps instead of 40 sound the same (waveforms correlate at 0.99 for short sentences) and take a third of the time."""
SLOW = 1.12
name = lambda id: id.replace("/", "-")
index = lambda: json.loads((HERE / "index.json").read_text())
speech = lambda items: [i for i in items if (HERE / "voices" / f"{i['voiceKey']}.flac").exists()]


SLOW_STYLE = "Cheerful and friendly, speaking slowly and carefully for a learner, with crisp articulation."
"""Stretching the predicted length alone often gives silence instead of slow speech. This wording with a length of 0.9 to 1.2 works better."""
# A single short word left to itself gets extra sounds behind it. A fixed length helps: about 0.15 s, and 0.14 to 0.2 s for each beat.
beats = lambda kana: len([c for c in kana if c not in "ゃゅょァィゥェォャュョ。"])
word_seconds = lambda kana: round(0.25 + 0.15 * beats(kana), 2)
# Pair words get more time, so that both words can be told apart. Seeds from 20 on get the time of a word: some voices fill
# the longer time with a dragged ending (ビルー). Odd seeds read the kana. Words with several readings always do.
pair_seconds = lambda kana: round(0.42 + 0.18 * beats(kana), 2)
# Seeds from 40 on are for words that no voice says clearly on their own: said after 次は、 (next), and cut in the pause.
# Seeds from 50 on also write the word in katakana.
# Seeds from 70 on speak slower: the sample of the voice is stretched before the model hears it, and the model then takes its pace.
# So do 45 and 48. The sound that is kept is never stretched itself. Most words of the test voice were made this way.
SLOW_SAMPLE, SLOW_PAIR_STYLE = 1.25, "Speaking slowly and clearly, like a teacher dictating a single word."
# Sixteen words needed yet another way: っつな and っつら for つな and つら, a word that sounds the same (気候 for きこう), はい。 in front instead of
# 次は、, or less time (あに from f1, 0.75 s, because the voice added a sound after the word). They are kept like the others, because it is the finished file that is checked.
CARRIER = "次は、"
KANA_ONLY = {"此処", "面", "角", "生", "難", "綱", "欄"}


def spoken(text: str) -> str:
    """A question in か rises only when it is written with a question mark. Only after a polite ending: 静か。 is a word and not a question."""
    text = text if text[-1] in "。？！" else text + "。"
    return re.sub(r"(?<=ます|です|せん|した)か。", "か？", text).replace("ＡＴＭ", "エーティーエム")


def pair_job(text: str, kana: str, seed: int):
    """What is said for a pair word, and how long it may take."""
    text = kana if seed % 2 or text in KANA_ONLY else text
    if seed >= 70: return text, round(0.5 + 0.2 * beats(kana), 2)
    if seed >= 50: text = "".join(chr(ord(c) + 96) if "ぁ" <= c <= "ゖ" else c for c in kana)
    return (CARRIER + text, round(1.0 + 0.18 * beats(kana), 2)) if seed >= 40 else (text, (word_seconds if seed >= 20 else pair_seconds)(kana))


def slow_sample(file: Path) -> str:
    """A copy of a voice's sample that speaks slower at the same pitch."""
    import parselmouth, parselmouth.praat, tempfile
    wav = tempfile.mktemp(suffix=".wav"); subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(file), wav], check=True)
    s = parselmouth.Sound(wav); man = parselmouth.praat.call(s.to_pitch(), "Get quantile", 0, 0, 0.5, "Hertz") < 170
    parselmouth.praat.call(s, "Lengthen (overlap-add)", *((60, 250) if man else (120, 400)), SLOW_SAMPLE).save(wav, "WAV")
    return wav


def after_pause(x, rate: int):
    """The sound from just before the word that follows the longest pause. x: samples from -1 to 1."""
    import numpy as np
    hop = rate // 200
    level = 20 * np.log10(np.array([np.sqrt((x[i * hop:i * hop + 2 * hop] ** 2).mean()) for i in range(len(x) // hop - 1)]) + 1e-9)
    on = np.flatnonzero(level > level.max() - 42)
    n, end = max((b - a, b) for a, b in zip(on, on[1:]))
    if n * 0.005 < 0.12: return None  # no pause to cut in
    start, fade = max(0, end * hop - int(0.06 * rate)), rate // 100
    out = x[start:].copy(); out[:fade] *= np.linspace(0, 1, fade)
    return out


def make(items, out: Path, n: int, first: int, only: set[str]):
    import torch
    from irodori_tts.inference_runtime import InferenceRuntime, RuntimeKey, SamplingRequest, save_wav
    old = index()
    todo = [i for i in speech(items) if (i["id"] in only if only else not (old.get(i["id"], {}).get("text"), old.get(i["id"], {}).get("voice")) == (i["text"], i["voiceKey"]))]
    voice = InferenceRuntime.from_key(RuntimeKey(checkpoint=os.environ["IRODORI"], model_device="cpu", split_rare_tokens=True))
    plain = {f: getattr(voice, f) for f in ("_load_reference_latent", "_decode")}
    for f, call in plain.items():  # the sound codec itself needs full precision
        def full(*a, call=call, **k):
            with torch.autocast("cpu", enabled=False): return call(*a, **k)
        setattr(voice, f, full)
    out.mkdir(parents=True, exist_ok=True)
    for i in todo:
        for seed in range(first, first + n):
            to = out / f"{name(i['id'])}.{seed}.wav"
            if to.exists(): continue
            more = {"duration_scale": SLOW, "style_caption": SLOW_STYLE} if i["speed"] < 1 else {"seconds": word_seconds(i["kana"])} if i["id"].startswith("word/") else {}
            text = i["text"]
            if i["id"].startswith("pair/"): text, more["seconds"] = pair_job(text, i["kana"], seed)
            sample = HERE / "voices" / f"{i['voiceKey']}.flac"
            if i["id"].startswith("pair/") and seed >= 70: more["style_caption"] = SLOW_PAIR_STYLE
            if i["id"].startswith("pair/") and (seed >= 70 or seed in (45, 48)): sample = slow_sample(sample)
            with torch.autocast("cpu", torch.bfloat16):
                r = voice.synthesize(SamplingRequest(text=spoken(text), ref_wav=str(sample), seed=seed, num_steps=STEPS, **{"style_caption": STYLE, **more}))
            sound = r.audio
            if i["id"].startswith("pair/") and 40 <= seed < 70:
                cut = after_pause(sound.float().cpu().numpy().reshape(-1), r.sample_rate)
                if cut is None: continue
                sound = torch.from_numpy(cut)[None]
            save_wav(str(to), sound, r.sample_rate)
            print(to.name, flush=True)


def tighten(x, rate: int, longest: float):
    """Shortens pauses that came out too long, inside the silence. Returns the sound and what was cut, in seconds."""
    import numpy as np
    hop, fade = rate // 200, rate // 100
    level = 20 * np.log10(np.array([np.sqrt((x[i * hop:i * hop + 2 * hop] ** 2).mean()) for i in range(len(x) // hop - 1)]) + 1e-9)
    quiet, cuts = level < level.max() - 42, []
    on = np.flatnonzero(~quiet)
    for a, b in zip(on, on[1:]):
        n = b - a - 1
        if n * 0.005 > longest: cuts.append(((a + 1 + n // 2) * hop - (n * hop - int(longest * rate)) // 2, n * hop - int(longest * rate)))
    out, last, ramp = [], 0, np.linspace(0, 1, fade)
    for at, n in cuts:
        out += [x[last:at], x[at:at + fade] * (1 - ramp) + x[at + n:at + n + fade] * ramp]
        last = at + n + fade
    return np.concatenate([*out, x[last:]]), [(at / rate, n / rate) for at, n in cuts]


def keep(items, takes: Path, chosen):
    rows = index()
    for i in speech(items):
        c = chosen.get(i["id"])
        if not c: continue
        file = f"{name(i['id'])}.flac"
        import numpy as np
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(takes / c["file"]), "-ac", "1", "-af", "aresample=24000:filter_size=64:cutoff=0.97", "-f", "f32le", "-"], check=True, capture_output=True).stdout
        sound, cuts = tighten(np.frombuffer(raw, np.float32), 24000, 0.75 if i["speed"] < 1 else 0.6)
        if c.get("fade"):  # seconds. For a last sound that is right but stops at full strength
            n = int(c["fade"] * 24000); sound = sound.copy(); sound[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", "24000", "-ac", "1", "-i", "-", "-sample_fmt", "s16", "-compression_level", "12", str(HERE / file)], input=sound.astype(np.float32).tobytes(), check=True)
        asks = [[round(t - sum(n for at, n in cuts if at < t), 3) for t in q] for q in c.get("asks", [])]
        rows[i["id"]] = {"voice": i["voiceKey"], "text": i["text"], "speed": i["speed"], "file": file, **({"asks": asks} if asks else {})}
    rows = {i["id"]: rows[i["id"]] for i in speech(items) if i["id"] in rows}
    (HERE / "index.json").write_text("{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}" for k, v in rows.items()) + "\n}\n")
    for f in HERE.glob("*.flac"):
        if f.name not in {r["file"] for r in rows.values()}: f.unlink()


if __name__ == "__main__":
    what, items, folder, *rest = sys.argv[1:]
    flag = lambda f, d: rest[rest.index(f) + 1] if f in rest else d
    items = json.loads(Path(items).read_text())
    if what == "make": make(items, Path(folder), int(flag("--n", 1)), int(flag("--seed", 1000)), {x for x in flag("--only", "").split(",") if x})
    else: keep(items, Path(folder), json.loads(Path(rest[0]).read_text()))
