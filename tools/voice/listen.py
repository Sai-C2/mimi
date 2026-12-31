"""
Measures takes of sentences, so that a person or a script can choose between them. It cannot say how natural a voice sounds.

  python tools/voice/listen.py jobs.json heard.json      jobs: [{"id", "file", "kana", "text", "notation"}]
  A word of a sound pair also needs "other": [kana, text], the other word of its pair.

For each take: what two recognisers hear, how strong the sound is above 8 kHz ("underwater" voices have nothing there), where the pitch falls in each phrase
against the accents in accents.json, and where each question lies and how far it rises. Needs the hiragana recogniser vumichien/wav2vec2-large-xlsr-japanese-hiragana
in $HIRAGANA, the SenseVoice model of sherpa-onnx in $SENSEVOICE, and torch, torchaudio, transformers, parselmouth and ffmpeg.
"""
import json, os, re, subprocess, sys, unicodedata, warnings
from multiprocessing import Pool
import numpy as np
warnings.filterwarnings("ignore")
BANDS = [(0, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 6000), (6000, 8000), (8000, 10000)]


# Other words with exactly the same sound, which a recogniser may write instead. The check (heard.ts) reads the same list.
SPELLED = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "spelled.json"), encoding="utf-8"))
KANA = re.compile("[ぁ-んァ-ヶー 。]+")


def wrote(transcript, kana, text):
    """Whether a transcript is this word, long vowels included."""
    t = transcript.strip("。 ")
    return bool(t) and ((bool(KANA.fullmatch(t)) and plain(t, True) == plain(kana, True)) or t == text or t in SPELLED.get(kana, ()))


def load(f, rate):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f, "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()

hiragana = lambda s: "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in s)
VOWEL = {c: v for v, row in {"あ": "あかがさざただなはばぱまやらわゃ", "い": "いきぎしじちぢにひびぴみり", "う": "うくぐすずつづぬふぶぷむゆるゅ", "え": "えけげせぜてでねへべぺめれ", "お": "おこごそぞとどのほぼぽもよろをょ"}.items() for c in row}

def plain(s, word=False):
    """One spelling for each sound: long vowels as ー, particles as said. In a single `word` は is never the particle, so はら and わら stay apart."""
    s = re.sub(r"[^ぁ-んー]", "", hiragana(unicodedata.normalize("NFKC", s)))
    out = ""
    for c in s.translate(str.maketrans("をぢづ", "おじず") if word else str.maketrans("をはへぢづ", "おわえじず")):
        v = next((VOWEL.get(x) for x in reversed(out) if x != "ー"), None)
        out += "ー" if c == "ー" or (c == "う" and v in ("お", "う")) or (c == "い" and v in ("え", "い")) or (c in "あえお" and v == c) else c
    return out

def distance(a, b):
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1]

def phrases(notation):
    """(beats, beats before the fall, question, pause after) of each accent phrase."""
    out = []
    for m in re.finditer(r"([^/、？]+)([/、？]*)", notation):
        beats, fall = [], None
        for c in m[1].replace("_", ""):
            if c == "'": fall = len(beats)
            elif c in "ァィゥェォャュョ": beats[-1] += c
            else: beats.append(c)
        out.append((beats, fall or len(beats), "？" in m[2], bool(re.search("[、？]", m[2]))))
    return out

def start():
    global MODEL, PROC, SENSE, VOC, torch, AF, praat
    import torch, torchaudio.functional as AF, parselmouth as praat, sherpa_onnx
    from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
    torch.set_num_threads(1)
    MODEL, PROC = Wav2Vec2ForCTC.from_pretrained(os.environ["HIRAGANA"]).eval(), Wav2Vec2Processor.from_pretrained(os.environ["HIRAGANA"])
    VOC, d = PROC.tokenizer.get_vocab(), os.environ["SENSEVOICE"]
    SENSE = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=f"{d}/model.int8.onnx", tokens=f"{d}/tokens.txt", language="ja", num_threads=1)

def listen(job):
    try: return job["file"], measure(job)
    except Exception as e: return job["file"], {"error": repr(e)[:300]}

def measure(job):
    x, hi, pad = load(job["file"], 16000), load(job["file"], 48000), 3200
    y = np.concatenate([np.zeros(pad, np.float32), x, np.zeros(pad, np.float32)])
    s = SENSE.create_stream(); s.accept_waveform(16000, y); SENSE.decode_stream(s)
    with torch.inference_mode(): lp = MODEL(PROC(y, sampling_rate=16000, return_tensors="pt").input_values).logits.log_softmax(-1)
    said = PROC.batch_decode(lp.argmax(-1))[0]
    fr = np.lib.stride_tricks.sliding_window_view(hi, 2048)[::1024]; e = (fr ** 2).mean(1)
    P = np.mean([np.abs(np.fft.rfft(f * np.hanning(2048))) ** 2 for f in fr[e > e.max() * 1e-4]], 0); q = np.fft.rfftfreq(2048, 1 / 48000)
    high = float(10 * np.log10(P[(q >= 8000) & (q < 10000)].sum() / P.sum() + 1e-12))
    # Where each beat starts.
    ph = phrases(job["notation"]); beats = [hiragana(b) for p in ph for b in p[0]]
    tok, own = zip(*[(VOC[c], n) for n, b in enumerate(beats) for c in b.translate(str.maketrans("ぢづゔ", "じずぶ")) if c in VOC])
    blank = PROC.tokenizer.pad_token_id; a, sc = AF.forced_align(lp, torch.tensor([list(tok)]), blank=blank)
    at = [None] * len(beats)
    for t, n in zip(AF.merge_tokens(a[0], sc[0], blank=blank), own):
        if at[n] is None: at[n] = t.start * 0.02 - pad / 16000
    for n in range(len(at)):
        if at[n] is None: at[n] = at[n - 1] + 0.08 if n else 0.0
    env = np.sqrt(np.convolve(x ** 2, np.ones(320) / 320, "same")); loud = np.flatnonzero(env > env.max() * 0.02) / 16000
    end = at[1:] + [float(loud[-1])]
    pt = praat.Sound(x.astype(float), 16000).to_pitch(0.005, 65, 500); F, T = pt.selected_array["frequency"].copy(), pt.xs()
    if (F > 0).any(): m = np.median(F[F > 0]); F[(F < m / 1.9) | (F > m * 2.4)] = 0  # octave errors
    f0 = []
    for s0, s1 in zip(at, end):
        z = F[(T >= s0 + 0.02) & (T < min(s1, s0 + 0.3) + 0.03)]; z = z[z > 0]
        f0.append(12 * np.log2(np.median(z)) if len(z) >= 3 else np.nan)
    falls, asks, n, since = [], [], 0, 0
    for beatsof, k, ask, pause in ph:
        N, g = len(beatsof), np.array(f0[n:n + len(beatsof)])
        def fall(j):
            u, d = g[max(0, j - 2):j], g[j:j + 2]; u, d = u[~np.isnan(u)], d[~np.isnan(d)]
            return round(float(u.max() - d.min()), 1) if len(u) and len(d) else None
        all_ = [fall(j) for j in range(1, N)]
        falls.append({"p": "".join(beatsof), "k": k, "at": all_[k - 1] if k < N else None, "falls": all_})
        n += N
        if ask:
            stop = at[n] if n < len(at) else float(loud[-1]) + 0.01
            inside = loud[(loud >= at[since]) & (loud < stop - (0.05 if n < len(at) else 0))]
            a0, a1 = max(0.0, at[since] - 0.03), float(inside[-1])
            v = [(t, f) for t, f in zip(T, F) if f > 0 and a1 - 0.6 < t <= a1 + 0.05]
            rise = round(float(12 * np.log2(np.median([f for _, f in v[-6:]]) / min(f for t, f in v if t < v[-1][0] - 0.025))), 1) if len(v) > 12 and a1 - v[-1][0] < 0.14 else 0
            asks.append({"from": round(a0, 3), "to": round(a1, 3), "rise": rise})
        if pause: since = n
    want = plain(job["kana"])
    voiced = F[F > 0]
    said_plain, pair = plain(said), job.get("other")
    if job.get("id", "").startswith("pair/") and not pair: raise ValueError("a pair word needs its other word")
    # For a pair word a long vowel counts as a letter of its own. Elsewhere it does not, because the hiragana recogniser often leaves it out.
    off = distance(plain(job["kana"], True), plain(said, True)) if pair else distance(want.replace("ー", ""), said_plain.replace("ー", ""))
    same = any(wrote(x, job["kana"], job["text"]) for x in (s.result.text, said)) and not (pair and any(wrote(x, *pair) for x in (s.result.text, said)))
    return {"text": job["text"], "same": same, "heard": s.result.text, "said": said, "off": off, "high": round(high, 1), "seconds": round(float(loud[-1] - loud[0]), 2),
            "pitch": int(np.median(voiced)) if len(voiced) else 0, "sure": round(float(sc[0].exp().mean()), 2), "falls": falls, "asks": asks}

if __name__ == "__main__":
    jobs = json.load(open(sys.argv[1])); done = json.load(open(sys.argv[2])) if os.path.exists(sys.argv[2]) else {}
    with Pool(int(os.environ.get("WORKERS", "4")), start) as pool:
        for f, r in pool.imap_unordered(listen, [j for j in jobs if j["file"] not in done]): done[f] = r
    json.dump(done, open(sys.argv[2], "w"), ensure_ascii=False, indent=0)
