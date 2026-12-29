"""
Makes the sentences with Irodori-TTS v5 Small (https://github.com/Aratako/Irodori-TTS, MIT) and keeps the chosen takes in content/source/speech.
Only needed when a sentence is new or changed. It runs on an ordinary computer, about 4 seconds of work for a short sentence on 4 cores.

  npx tsx tools/content/sentences.ts > items.json
  python tools/voice/irodori.py make items.json takes/ [--n 1] [--seed 1000] [--only line/d1/0,…]   writes takes/<id>.<seed>.wav for every sound that is missing
  python tools/voice/listen.py takes/ items.json > heard.json                                     measures the takes
  python tools/voice/irodori.py keep items.json takes/ chosen.json                                chosen.json: {"line/d1/0": {"file": "….wav", "asks": [[0.1, 1.4]]}}

Needs the repository of Irodori-TTS on PYTHONPATH, its weights in $IRODORI, and ffmpeg.
A voice is fixed by its sample in content/source/speech/voices. The samples were made by the same model from a written description, so no real person is imitated.
"""
import json, os, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[2] / "content/source/speech"
STYLE = "Cheerful and friendly, speaking naturally with crisp articulation."
STEPS = 24
"""Half precision and 24 steps instead of 40 sound the same (waveforms correlate at 0.99 for short sentences) and take a third of the time."""
SLOW = 1.33
name = lambda id: id.replace("/", "-")
index = lambda: json.loads((HERE / "index.json").read_text())
speech = lambda items: [i for i in items if (HERE / "voices" / f"{i['voiceKey']}.flac").exists()]


def spoken(text: str) -> str:
    """A question in か rises only when it is written with a question mark."""
    text = text if text[-1] in "。？！" else text + "。"
    return text.replace("か。", "か？")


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
            more = {"duration_scale": SLOW} if i["speed"] < 1 else {}
            with torch.autocast("cpu", torch.bfloat16):
                r = voice.synthesize(SamplingRequest(text=spoken(i["text"]), ref_wav=str(HERE / "voices" / f"{i['voiceKey']}.flac"), style_caption=STYLE, seed=seed, num_steps=STEPS, **more))
            save_wav(str(to), r.audio, r.sample_rate)
            print(to.name, flush=True)


def keep(items, takes: Path, chosen):
    rows = index()
    for i in speech(items):
        c = chosen.get(i["id"])
        if not c: continue
        file = f"{name(i['id'])}.flac"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(takes / c["file"]), "-ac", "1", "-af", "aresample=24000:filter_size=64:cutoff=0.97", "-sample_fmt", "s16", "-compression_level", "12", str(HERE / file)], check=True)
        rows[i["id"]] = {"voice": i["voiceKey"], "text": i["text"], "speed": i["speed"], "file": file, **({"asks": c["asks"]} if c.get("asks") else {})}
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
