# Analyzer evaluation

This is the check behind the table in the main README. It uses synthetic fluent speech, so it tests the logic and the false-alarm rate. It says nothing yet about real stuttered speech.

Run these from this folder, in order. The first three take a while, and the saved results let you skip straight to the last two.

```bash
node corpus-make.mjs
python corpus_eval.py
python whisper_corpus.py
node corpus-score.mjs
node rep-score.mjs
```

| File | What it does |
|---|---|
| `corpus-make.mjs` | Renders 20 fluent lines in 4 voices with Kokoro |
| `corpus_eval.py` | Measures each line, plus controlled edits with a known answer: repeat, hold, block, spike, trail, gentle, hard |
| `whisper_corpus.py` | Transcribes fluent and repetition lines with the real worker settings, about 6 s a line on this laptop |
| `corpus-score.mjs` | Scores the judge on those measurements, using stand-in words |
| `corpus-dist.mjs` | Prints the measurement distributions that set the thresholds |
| `rep-score.mjs` | Scores repetition on real word timings at several cutoffs |

The repetition edits vary each repeat in pitch, length, and level, because exact copies would flatter the detector. Sound repetition has to be read from `rep-score.mjs`. `corpus-score.mjs` uses stand-in words, so its repetition column is not meaningful.

## Real recordings

The numbers above all come from synthetic speech. The app has a recorder for the real thing: in Settings, press and hold the word "Settings" for a second. Record ten of each kind, then share the file to this computer and put it in `eval/real/`, which git ignores.

```bash
node eval/real-score.mjs
```

It prints what each kind of take was called and the numbers behind it. Set `LIMITS` in `server/targets.mjs` and `FACE` in `server/face.mjs` from those, and keep `server/fluent.test.mjs` passing.
