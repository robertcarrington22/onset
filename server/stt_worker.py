"""Local speech-to-text worker. No key, no cloud, no audio leaves the machine.

Reads one JSON request per line on stdin: {"id": 1, "path": "turn.webm", "measure": true}
Writes one JSON reply per line on stdout:
{"id": 1, "text": "...", "words": [...], "acoustic": {...}}

The acoustic measurements come from server/acoustics.py. They run here because
this is the one place the waveform exists, and it is gone right after. They run
only when the request sets "measure", which only Practice does: Talk is never
analyzed, so nothing about how a Talk turn sounded is even calculated.

Settings are chosen for stuttered speech, and each one matters:

- Voice-activity detection is used only to skip silence during transcription.
  It never ends a turn. Timestamps are mapped back to the original audio, so a
  six-second block stays a six-second gap, and Whisper does not get a chance
  to invent words inside the silence.
- compression_ratio_threshold is off. Repeated words compress well, and the
  default treats that as a failure and retries until the repeats are gone.
- condition_on_previous_text is off, so one misheard stretch does not spread.
- The initial prompt biases the model toward keeping fillers and repeats.
"""

import json
import os
import sys

import av
import numpy as np
from faster_whisper import WhisperModel

from acoustics import analyze

MODEL = os.environ.get("ONSET_WHISPER_MODEL", "small.en")
PROMPT = "Um, so, uh, I-I was, I was thinking, like, hmm, m-m-maybe we we could, c-could go."
SAMPLE_RATE = 16000


def decode(path):
    """Any container the browser records (webm, ogg, mp4, wav) to 16 kHz mono floats."""
    resampler = av.AudioResampler(format="s16", layout="mono", rate=SAMPLE_RATE)
    chunks = []
    with av.open(path) as container:
        stream = container.streams.audio[0]
        for frame in container.decode(stream):
            for out in resampler.resample(frame):
                chunks.append(out.to_ndarray().reshape(-1))
        for out in resampler.resample(None):
            chunks.append(out.to_ndarray().reshape(-1))
    if not chunks:
        return np.zeros(0, dtype=np.float32)
    return np.concatenate(chunks).astype(np.float32) / 32768.0


def measured(audio):
    try:
        return analyze(audio)
    except Exception as err:  # losing the measurements must not lose the words
        print(f"acoustic analysis failed: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
        return None


def transcribe(model, path, measure=False):
    audio = decode(path)
    if audio.size == 0:
        return {"text": "", "words": [], "acoustic": None}
    acoustic = measured(audio) if measure else None
    segments, _ = model.transcribe(
        audio,
        language="en",
        beam_size=5,
        word_timestamps=True,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 400, "speech_pad_ms": 150},
        condition_on_previous_text=False,
        compression_ratio_threshold=None,
        initial_prompt=PROMPT,
    )
    words = []
    for segment in segments:
        for w in segment.words or []:
            words.append({
                "text": w.word.strip(),
                "start": round(w.start, 3),
                "end": round(w.end, 3),
                "prob": round(w.probability, 3),
            })
    return {"text": " ".join(w["text"] for w in words).strip(), "words": words, "acoustic": acoustic}


def main():
    model = WhisperModel(MODEL, device="cpu", compute_type="int8")
    print(json.dumps({"ready": True, "model": MODEL}), flush=True)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        request = json.loads(line)
        try:
            reply = transcribe(model, request["path"], bool(request.get("measure")))
        except Exception as err:  # a bad clip must not kill the worker
            reply = {"error": f"{type(err).__name__}: {err}"}
        reply["id"] = request["id"]
        print(json.dumps(reply), flush=True)


if __name__ == "__main__":
    main()
