# Onset

iPhone practice app for adults who stutter. Start with README.md for how it runs. This file is the state of things and the rules that aren't obvious from the code.

## Where things are
- `mobile/` the app (Expo SDK 57, expo-router). `npm --prefix mobile run sync` copies shared engine files from `server/`; edit them there.
- `server/` shared engine and its tests: `node --test server/*.test.mjs`. `worker/` is the hosted half (Cloudflare Worker onset-api).
- `design/concepts/` the design board and tap-through. `python build.py` there writes `project/`. `A0-Try-it.dc.html` is the prototype.
- `server/bank/` the practice text bank. `BRIEF.md` is how lines are written, `rules.mjs` what's allowed, `check.mjs <sound>` the checker, `build.mjs` makes `bank.json`, `pick.mjs` picks unsaid lines first.
- `server/checkin.mjs` Speech and Mind scores. `server/wins.mjs` the Win count graph.

## State, December 16, 2026
- App 1.3.0 build 5 is uploaded to App Store Connect. It has the new Today and practice run, and the real voice line.
- Designed on the board, NOT in the app: little-wins Today, Practice hub and sets, all 26 sounds, the end-of-practice page (`a_takes.py`), Progress with Win count and its graph, the check-in, Community.
- Text bank: being doubled toward about 45,000 lines. Not wired into the app yet. Replace `focusedLines` in `mobile/src/plan.ts`, keep a said-history, use `pickLines`.
- The app must store before those ship: a wins list by day (with ones people add), check-in answers, and `how` and `sure` on a Report.
- App 1.3.0 still says "Your creek is a river" after practice. Never name the water in words.

## Rules
- Every page must serve a purpose the person can see. If it only collects data or shows a number, cut it or fold it in.
- Little wins lead. Praise things done (stayed with a word, eased in, said it for real), never sounding fluent, and never on a guess.
- Only a tap ends a turn. No timers. Nobody is cut off.
- The camera never asks the person to label a block.
- No filler words, and nothing about how someone talks, in practice lines.
- Copy: plain, no small labels above headings, no all caps, no periods on headings. Not: just, fix, cure, smooth, brave, journey, overcome, fight, streak, missed, failed, "slow down", "breathe", "take your time".
- Don't show how many lines are left. Don't average, rank or compare wins.
- iOS native feel, soft motion with a Reduce Motion path, 44pt targets, 4.5:1 contrast. Nothing on the lock screen says what the app is for.
- The check-in is not a validated clinical scale. A speech therapist should review its questions, and the On purpose and Telling people sets.
- Community needs accounts, a server, 18+, report, block and leave before it can be built.
- Don't run an EAS build without being asked. JavaScript-only changes can go out as an update to runtime 1.3.0.
- Never print or commit keys. The Anthropic key lives only in the Worker.
