# Onset

iPhone practice app for adults who stutter. Start with README.md for how it runs. This file is the state of things and the rules that aren't obvious from the code.

## Where things are
- `mobile/` the app (Expo SDK 57, expo-router). `npm --prefix mobile run sync` copies shared engine files from `server/`; edit them there.
- `server/` shared engine and its tests: `node --test server/*.test.mjs`. `worker/` is the hosted half (Cloudflare Worker onset-api).
- `design/concepts/` the design board and tap-through. `python build.py` there writes `project/`. `A0-Try-it.dc.html` is the prototype.
- `server/bank/` the practice text bank. `BRIEF.md` is how lines are written, `rules.mjs` what's allowed, `check.mjs <sound>` the checker, `build.mjs` makes `bank.json`, `pick.mjs` picks unsaid lines first.
- `server/checkin.mjs` Speech and Mind scores. `server/wins.mjs` the Win count graph.

## State, December 17, 2026
- App 1.3.0 build 5 is uploaded to App Store Connect. It has the first flow design and the real voice line.
- The design board is now the app's UI, everywhere. Sent to phones as an update to runtime 1.3.0 on December 17: three tabs (Today, Practice, Progress), little wins, all 26 sounds and sets, the end-of-practice page, Win count graph, the check-in and its two scores, talking and rehearsing on the water, the real thing before and after, the line menu. Checked in the browser, light, dark and small screen. Waiting on the owner's word from a real iPhone.
- Every page is glass on deep water. `Screen`, `Group`, `Row`, `Opt` and the rest in `mobile/src/ui.tsx` draw it, so a new page built from them matches. Tokens in `theme.ts`: water by default, `Surface` switches to sheet colours.
- Larger Text works on every page (`mobile/src/type-size.tsx`). Text that's read grows to 2.6 times, headings up to 56 points. Use `Words`, `T`, `Big` or `Say`, not a bare `Text`, and never cap lines to make something fit. `useFrame()` says when to stack (`large`), when the buttons join the scroll (`tight`) and when a still page becomes a scrolling one (`huge`). Today, Practice and Progress share `tab-page.tsx`.
- On the board but not in the app, because they need a new build: Lock Screen, Dynamic Island, widgets.
- Talk has no tab. It's under Something easier, and under Everyday > A whole conversation.
- Text bank: 46,760 lines, done. Single "th" words stop at 163 on purpose. The app picks unsaid lines first (`mobile/src/bank.ts`).
- Community is on hold. A feed and a small-circle version were both turned down as too much. Next: workshop something much simpler with the owner before drawing or building.
- The app's saved state is schema 3. Old sessions and reports become wins the first time it opens.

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
