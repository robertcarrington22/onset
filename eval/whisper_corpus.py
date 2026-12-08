"""Transcribes fluent lines and repetition-edited lines exactly as the worker would,
so the judge can be scored on real word timings."""
import glob, json, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "server"))
import numpy as np
import acoustics as A
import stt_worker as W
from faster_whisper import WhisperModel

os.environ.setdefault("OMP_NUM_THREADS", "4")
here = os.path.dirname(os.path.abspath(__file__))
sys.argv = ["x"]
src = open(here + "/corpus_eval.py", encoding="utf-8").read().split("edits = {")[0]
exec(src)  # load, trim, room, the edits, and `lines`


def wobble(piece, k):
    """A repeat is never an exact copy: each one drifts in pitch, length, and level."""
    rate = 1 + 0.035 * np.sin(k * 2.1 + 0.7)
    n = int(piece.size / rate)
    out = np.interp(np.linspace(0, piece.size - 1, n), np.arange(piece.size), piece)
    out = out * (0.85 + 0.2 * rng.random()) + 0.012 * np.max(np.abs(out)) * rng.normal(0, 1, n)
    return out * np.hanning(n) ** 0.25


def edit_repeat_real(x, times=3):
    u = mid_unit(x)
    if u is None:
        return None
    a = u["start"] * A.HOP
    size = int((0.09 + 0.04 * rng.random()) * SR)
    piece = x[a : a + size]
    parts = [x[:a]]
    for k in range(times):
        parts.append(wobble(piece, k))
        parts.append(np.zeros(int((0.07 + 0.08 * rng.random()) * SR)))
    parts.append(x[a:])
    return np.concatenate(parts)


model = WhisperModel(W.MODEL, device="cpu", compute_type="int8", cpu_threads=4)
names = list(lines)[:: 2] if len(sys.argv) > 1 else list(lines)
out = {"fluent": [], "repeat": []}
t0 = time.time()


def run(name, fn):
    for i, fname in enumerate(names):
        y = fn(lines[fname])
        if y is None:
            continue
        y = room(y).astype(np.float32)
        ac = A.analyze(y)
        segs, _ = model.transcribe(
            y, language="en", beam_size=5, word_timestamps=True, vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 400, "speech_pad_ms": 150},
            condition_on_previous_text=False, compression_ratio_threshold=None, initial_prompt=W.PROMPT,
        )
        words = []
        for s in segs:
            for w in s.words or []:
                words.append({"text": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)})
        out[name].append({"file": fname, "text": " ".join(w["text"] for w in words), "words": words, "acoustic": ac})
        if i % 10 == 0:
            print(name, i, round(time.time() - t0), flush=True)
            json.dump(out, open(here + "/corpus-words.json", "w"))


run("fluent", lambda x: x)
run("repeat", edit_repeat_real)
json.dump(out, open(here + "/corpus-words.json", "w"))
print("done", round(time.time() - t0))
