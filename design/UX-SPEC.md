# Onset UX spec

Companion files: `design/prototype.html` (open it in a browser; on a wide screen it has a map of every state with a note on each) and `design/ENGINE-NEEDS.md` (what the server has to change).

The product in one sentence: **Onset gets a person who already has tools to keep using them in real life, after the people who used to check on them are gone.**

The rule behind every screen: **hold the commitment, never grade the person.** The app asks for honest reports, not good ones. Someone can have a terrible month and still be doing everything the app asks by telling it so.

The sample person throughout is Daniel, 31, fourteen weeks past a 12-day intensive, in a shared apartment. He gets stuck on d, k and p at the start of sentences, finds phone calls hard, and gives the name "Mike" at coffee shops.

---

## 1. Stances, and what I pushed back on

All the decided stances are kept. Fluency is not the headline, practice aims toward hotspots, nothing ends a turn but the person, Talk never comments, blocks the mic alone hears stay "probable" (Dec 8: with the camera on, a block it is sure of is named plainly, and the camera never asks the person anything; it learns their face from their own pauses after punctuation and from blocks the mic clearly heard), word swaps come from self-report and known scripts, and practice is distributed with faded feedback. One is extended: "nothing ends a turn" now covers the hold and "I wasn't finished" (section 4).

**Changes to the current build**

| Current build | Change | Why |
|---|---|---|
| Review after every turn | Rate yourself first, then at most one thing, on a fading schedule | Self-evaluation is what Ingham-style maintenance trains, and faded feedback is the motor-learning finding the project already accepted. Per-turn review teaches people to wait for a verdict. |
| Word highlighting in red and amber | Removed | It is a marked-up transcript of a person's worst moments. Red is now reserved for real software failures, never speech. |
| Words-per-minute chip | Removed | Rate is a pressure metric, and it penalizes the patient use of technique the app wants. |
| "Trend: rougher lately" from events per 100 words | Hidden from the person | It runs backward from courage. Harder situations raise it, and the score drops when people avoid. It is also confounded by AI-listener fluency, repeat reading, and speech with targets on. |
| Live transcript while speaking | Removed | Watching the software mangle a block in real time is the "daily insult" from the dossier. |
| Running `recording · m:ss` timer | Removed | A timer during a block is a clock on someone's hardest moment. |
| Open-ended chat log as the home screen | Sessions start and end | "That's it for today" is a feature. An endless surface gives no way to be finished. |
| "No rush", "Take all the time you need" | Removed | Saying so implies a rush exists and that the app has noticed. The patience has to be behavior, never copy. The founder's new ban makes this official. |

**Changes to the brief or the dossier**

1. **"Based on how the user stutters" is the wrong main axis.** What a real week depends on is mostly *where* someone holds back and what they avoid. Sounds matter less, and AI-talk events predict little about the real world. So situations and avoidance drive the plan, and sounds only seed the lines. I kept the sound profile, but in a supporting role.
2. **No locked rungs.** The dossier's rung-unlock model is out. Exposure research favors mixing hierarchy items out of order, and locks are the kind of game mechanic people who stutter dislike. The ladder is a personal map that the person can reorder, and every rung is available every day.
3. **The progress criterion is not fear falling.** Fear dropping during exposure doesn't predict long-term outcome (Craske 2014). A rung moves on attempts and on predictions not coming true, never on "I felt less anxious".
4. **No reassurance before a challenge.** It feels kind and it may undercut the learning, because the learning comes from the gap between what was expected and what happened. The warm words come afterward, and the evidence lines stay off the challenge screen.
5. **Comebacks are quiet, not celebrated.** The dossier suggests celebrating returns. A celebration tells the person that the gap was a big event, so the return gets a plain line and a quiet +1.
6. **Not 2 to 3 sessions a day.** That's clinic dosing, and on the phone of someone with a job it fails by week two. The plan is one five-minute session (eight lines by default, 4 to 16 in Settings) on four chosen days, plus one real thing a week.
7. **No cohorts in v1.** Small groups are the most wanted thing in the dossier and the most expensive to run. The founder should run one by hand with six alumni first and learn what it takes.
8. **No skip tokens or repair mechanics.** A token count makes a broken state possible. Removing the streak removes the need to repair one.
9. **No word "stutterers" in the product.** The copy says "you", and uses the word the person chose at setup.

**Costs I'm accepting, stated plainly**

- Streaks raise engagement. Removing them will cost some daily return (Silverman and Barasch 2023). I accept it because a broken streak drives people away right at the moment that matters most here, and a relapse-prone user will break one.
- An app with no human has a ceiling. Supportive Accountability (Mohr 2011) says a human adds real value, and section 5 buys the smallest possible amount of it.
- No-voice sessions keep the habit but do not train the motor skill, and the app says so.
- Talk doesn't count as practice, so someone who only talks won't show progress. The AI-fluency split in the dossier makes counting it dishonest.

---

## 2. Structure

Four tabs, hidden during a session or an open turn so a stray thumb can't end anything.

- **Today**: the one thing to do, this week's real thing, and exits for a bad moment.
- **Ladder**: the person's situations, hardest at the top.
- **Talk**: conversation with no notes. It counts for nothing and is never analyzed.
- **Progress**: what you've done, then how it has felt, then the pattern.

Settings sits behind an icon. Check-in and return are flows that appear on Today, not places to visit.

**Audience.** Alumni in the first 90 days after therapy come first. Someone with no therapy history still gets a working app. They see "say it your way" instead of targets, and a pointer to an SLP and the NSA.

---

## 3. The core loop

**Tuesday, five minutes.** Daniel set up "After I pour my coffee, at the kitchen table, four days a week". The lock screen at 7:40 says "Coffee, then five minutes." That line is his cue, and nothing on it reveals what the app is for. (Reminders roughly doubled practice in the dossier evidence, and implementation intentions are the strongest behavior finding in it.)

1. **Today** shows the headline, two lines of plan, and "Two days so far this week." It never says "2 of 4". It has exits: Can't talk here, Rough day.
2. **Warm up.** Four known lines, loaded with his hotspots. It is one take and gets no spoken reply, so no hold logic applies. A known script is also where the analysis is reliable.
3. **Main block.** Tuesday is a pharmacy rehearsal with Ana. The block rotates: rehearsal, a reading block with targets, a spoken prompt, voluntary stutter or disclosure practice. Lines never repeat within a week, because repeat reading lowers stuttering by itself and would fake progress.
4. **Your read first.** "Did you say what you meant to say?" and "Did it still sound like you?"
5. **Notes, sometimes.** One thing and one next step, no numbers.
6. **"That's it for today."** The app tells him to stop, and the rest of the screen points at Thursday.

**A real-world challenge.**

*Set.* Pick a rung, or accept the plan's pick. Then:
- What, where, after what ("When they ask for a name, say Daniel", the coffee counter, after the train on Thursday).
- **What will the other person do?** Not "how will you feel", and not "will I stutter". A specific outcome that can be checked: "They'll ask me to repeat it, and the line behind me will get annoyed." This is the expectancy-violation step.
- How sure are you?
- How do you want to say it: with targets, stuttering on purpose, however it comes out, or telling them first. All four count.
- Close: "**This counts if you say it.** How it comes out doesn't change that."

*Attempt.* The app stays out of it and never records a real call, for consent-law reasons and because a phone in hand is a safety signal. "Something coming up?" on Today gives a two-minute warm-up with one first line, and no "it'll be fine".

*Report.* Under 30 seconds, by tapping. Speaking is never required.
1. Did you go? Yes / I started, then changed it / Not this time.
2. Their own prediction shown back, then what happened: That didn't happen / Some of it / It happened, and I handled it / It happened, and it was hard.
3. **Did you say what you meant to say?** The words I meant / I changed a word / Someone else said it for me. This tap catches the swaps audio can't see.
4. One line to keep, optional.
5. "Logged." The two statements side by side, then "10 of the 15 you've predicted went better than you expected." What next: same thing in a different place (variety over repeats), something else, decide at check-in.

*Branches.*
- **Not this time.** "What got in the way?" chance never came up / backed out / forgot / rather not say. Backing out is read as a sizing problem: "Backing out tells me the step was the wrong size." Options: smaller, another day, rehearse, drop it.
- **It was hard.** "That sounds hard. You went, and it counts." If someone was unkind: "That's on them." Then Talk about it, or Leave it here. No silver lining, no reframing.
- **The prediction came true.** Nothing is lost. "It happened, and I handled it" is a real answer and often the most useful one.

**Weekly.** Sunday check-in, section 5.

---

## 4. The turn: finishing the sentence

The founder's hard requirement. The voice partner lets the person finish. It never speaks over or answers someone stuck mid-sentence. This is the app's defining behavior, and it applies in Talk and Rehearsal, where a reply is waiting. Reading blocks have no reply, so they don't need it.

Block's Dessa model is unavailable (no API, weights, or system prompt), so nothing here uses overlapping speech or interjections. The partner speaks only after a turn has ended.

| State | On screen | What ends it |
|---|---|---|
| **Idle** | Partner's words. Talk, Type instead. | Person taps Talk |
| **Listening** | "Tap Done when you're done." A slow dot on a ring that doesn't respond to sound. Done. Let this one go. | Only a tap. Never silence, time, or length. |
| **Held** | Done tapped, but the sentence plainly stopped partway. "Still listening." Mic open, partner silent. First time only: "Tap Done again if that was everything." | Another tap of Done **always** ends the turn |
| **Thinking** | Three still dots. "I wasn't finished." | Reply arrives, or the person taps |
| **Speaking** | Words in full on screen. "I wasn't finished." Skip the voice. | Reply ends, or the person taps |
| **I wasn't finished** | Voice stops at once and the reply vanishes, from the screen and from the conversation history. "Still listening." Mic open. | What they say next joins the **same** turn, and Done sends it all |

The rules that make this feel right:

- **The hold never explains itself.** It says "Still listening." and nothing about why. Any reason would be a comment on their speech.
- **One extra tap is the most it can ever cost.** There is no second check, so a wrong hold costs one tap. A wrong non-hold is covered by "I wasn't finished". Between them, the person always wins.
- **Nothing is on a clock.** A 40-second block looks identical to a 4-second pause. The dot keeps its pace, and no prompt appears. Thirty minutes into an open mic (someone left the room, say) a visual note can appear, and it still doesn't end the turn.
- **"Let this one go"** throws a turn away unsaid and unreviewed.
- **Listener settings carry pressure in content only.** Rehearsal offers Patient, Ordinary and Brisk. Brisk replies are short, and it may say "Sorry, say the name again?" after the turn. It's opt-in, in Rehearsal only, and never raises itself. No setting interrupts. Talk is always Patient.

### What the partner must never say

The app's own copy follows the same list, so this also replaced the existing opener ("Hey. No rush here...") with "Hey. What's going on today?" and the listening hint ("Take all the time you need...") with "Tap Done when you're done."

**Banned by the engine:** "take your time", "relax", "slow down", "take a breath".

**To add:**
- Reassurance about pace or nerves: "no rush", "take a moment", "whenever you're ready", "no pressure", "it's okay", "don't worry", "calm down", "breathe".
- Anything starting "just": "just say it".
- Checking on a silence: "are you still there?", "what are you trying to say?", "still with me?"
- Filling in: "did you mean...", or any finished word or guess.
- Praise for speaking: "good job", "you're doing great", "you did it", "that was smooth".
- Anything with "smoothly", "fluent", or "better" about their speech.

Exception: the person's own disclosure line, "I stutter, so it may take me a moment", is theirs to say. It is written as informative, not apologetic, because that's what the listener research supports (Byrd 2017; 2024 replication). Never "Sorry".

---

## 5. Accountability without shame

**The commitment is to report honestly, not to perform.** Mohr's model puts accountability in process-oriented expectations that the person helps set. So the one thing a person is asked never to skip is the check-in, and "I did nothing" is a complete, fully counted check-in. Nobody can fail it.

**The agreement** is made in their own words at setup: if-then cue, place, and 3, 4 or 5 days a week. Default four. Any four count, so a bad Tuesday isn't a broken anything. The default also includes one real thing a week.

**What's shown.**
- Daily: "Two days so far this week." Nothing else.
- No streaks, no calendar with blanks, no XP or levels, no rings to close, nothing that can be lost.
- Milestones (added Dec 8, 2026, at the founder's request to gamify): lifetime counts of effort that only go up. Tracks are lines out loud, days practiced, gentle starts, lines stuttered on purpose, real things tried, and line lengths tried. None counts fluency, since rewarding stutter-free lines would reward word swaps and avoidance. No daily or consecutive-day track, since that is a streak by another name. They show quietly at the end of a session and on Progress, with a bar toward the next one.
- The week shows as the plan's own slots filling (any days count), not as dated days.
- Progress shows counts that can't fall: real things tried, comebacks.
- Once a week, and only then, plain numbers: "3 days practiced. You said 4." followed by a question, "Was 4 the right number?" Adults can take facts. What hurts is judgment and loss, and neither is in that sentence.

**The check-in** is five short screens: said versus done; two numbers (0 to 9); "Was there anything you didn't say?"; next week's plan as Stretch, Hold or Ease; an optional line to their person. It runs weekly for 12 weeks. Then, if things are steady, it offers every 2, then 4, then 8 weeks, the person's choice, following the dossier's expanding schedule. It offers to go back to weekly if the radar fires.

**Pre-planning the lapse.** At setup, on a good day, the app says about 7 in 10 people report some relapse and that this doesn't mean the work failed. The person writes a note to a future bad week, and chooses how much they want to hear from the app when they go quiet.

### Day 12 after a missed week

Last session was day 5, a Sunday. The person chose "remind me less, then stop".

| Day | What happens |
|---|---|
| 6 to 8 | Normal cue, unchanged. A missed day isn't an event, and Lally's data says it does no harm. |
| 9 | After three unanswered cues, the daily cue stops. Nothing is said about stopping it. |
| 12, Sunday | One note, tied to the check-in: "Your check-in's ready, whether or not there's anything in it." It's the commitment that can't be failed, so it gives a reason to open the app that isn't about having failed. |
| 20, Monday | One note, on a fresh-start landmark: "Monday. Five minutes if you want them." |
| 26, Sunday | Last note: "I'll stop reminding you. Everything's here." |
| After | Silence, unless the person has asked otherwise. At most a first-of-the-month note, twice. |

Never more than one of these in a week. The day 13 Monday is skipped for that reason.

The app never says "we miss you", never counts days away, and never mentions the gap in a notification. Barasch's work says messages highlighting a recent failure typically don't work. After a break, people turn their attention away, so a guilt notification is both unkind and ineffective.

**Opening the app on day 12** (screens `ret-1` to `ret-4`):

1. "Hi, Daniel. Your ladder and your notes are as you left them. There's nothing to catch up on." No day count. Two exits: Tell me how it's been, or Go straight to two minutes.
2. "What's been going on?" Life got busy / I felt fine and didn't need it / Speech got harder / I was avoiding this / Rather not say.
3. A reply specific to that answer. The wording keeps causes specific and temporary rather than "you stopped", because stable self-blame is what turns a slip into a relapse (Marlatt's abstinence violation effect). "I felt fine" is treated seriously, because feeling fine is how practice usually ends.
4. Their own note, with the words they wrote.
5. "Here's what I changed." The next three sessions are two minutes. Their old real thing waits with no due date, the backlog is silently gone, and the ladder hasn't moved. **This counts as their check-in.** "It's the fourth time you've come back."

**Relapse radar.** If the self-rating rises 2 or more above their own recent level, or two weeks pass silently, the app offers a two-week tune-up of short daily sessions. It's always opt-in. The app never uses the word "regressed".

### Human accountability: how little is enough

**One person, one line, once a week, sent by you.** After a check-in the app drafts a sentence they can edit: "3 days this week, and I gave my real name at the counter." It goes through the phone's own share sheet to one person they picked, usually a partner, friend, or therapy alum.

The person sees no data, gets no alerts, and is not told about lapses. The app doesn't send anything by itself. If the sender doesn't share, nothing happens. This offers the "someone knows" effect without creating a watcher, and it's offered at the first check-in rather than during setup.

Also: a one-page export for an SLP, which the person assembles and sends, and pointers to NSA chapters. No leaderboards, no public profiles, no money commitments.

The founder knows what's missing. A human coach would help more than this, and the concierge cohort in section 12 is how to find out what's worth building.

---

## 6. How it learns, and how the plan is made

**What it learns from, in order of how much it counts.**
1. Setup: their word, their background and how long ago (which changes vocabulary and how often it checks in), what they want to say more of, and each situation as Fine / Hard / Avoid. No speaking is required in setup.
2. Real-world reports: went or not, what happened, whether they said what they meant.
3. Check-ins: two numbers, and "anything you didn't say?"
4. Corrections: "It was a block" / "I was thinking".
5. Known-script alignment: planned word versus spoken word, the only mechanical source of swap signals.
6. Audio analysis of practice: sound and position hotspots, which seed lines.

The first session is three minutes (passage, thirty seconds of talk, full name) with no score. "I'll need about a week before I can say anything useful." Talk is never used.

**The plan is ordinary code, and Claude only writes the words.** Rules decide what's in a week. Claude writes the lines and the "why" sentences. So the plan can be explained, tested, and audited by an SLP, and a model can't quietly invent a hard challenge for a fragile week. In plain terms:

- **A week** is the agreed number of sessions plus one real thing.
- **A session** is a warm-up plus one main block, and the block type never repeats two days running.
- **Real-thing selection**: start with rungs from the easier half. After that, roughly one in three picks comes from higher up, out of order, on purpose (variable exposure). A rung marked Avoid is never auto-picked in the first two weeks.
- **Hotspots**: the top one or two sound-and-position pairs load the lines. Practice always aims at them.
- **Stretch** if the last two real things happened and the held-back number didn't rise. **Hold** if mixed. **Ease** if held-back rose by 2 or more, they had a rough week, or they backed out twice.
- **Ease is smaller, not empty.** One easier real thing stays on, because avoidance grows in the gap. The person can still drop it.
- The app **suggests** and the person **decides**, every week.

**Trust and override.** Every plan item has "Why this?" in one plain sentence tied to their own data, with Swap and Shorten beside it. Their override wins and is never argued with. If someone swaps away a hotspot line three times, it asks once, at check-in: "You've skipped the d lines a few times. Too much right now, or not useful?" It never blocks them.

**The ladder.** Eight to ten situations, hardest at the top, seeded from setup and reordered by up and down buttons (not drag, for one-handed and screen-reader use). Status words only: Regular, Tried 3 times, Not yet, This week. An "I avoid this" marker sits beside the status. No locks and no percentages. Rungs hold their kept lines, so hard days have evidence.

---

## 7. Feedback that doesn't hurt

**The order is always** their read, then the app's one thing, then details only on request.

**One thing, one next step.** "You gave your full name when Ana asked, and you kept 'date of birth' as it was." It's about saying what they meant, not sound quality. Then "Tomorrow's lines stay on d and k at the start of a sentence."

**"See what I noticed"** opens probable items with their correction: "A long pause before 'Daniel'. Probably a block. Could have been thinking." It was a block / I was thinking / Not sure. No type labels unless asked.

**"What I heard"** is closed by default. Likely hallucinations are replaced by "(couldn't make this part out)", because Whisper invents words on repeated sounds. "That's not what I said" takes the blame for the software and removes the turn from the pattern.

**Swaps** are only ever asked about, with "I may have misheard".

**The fade.** Nothing in week 1, most sessions in weeks 2 and 3, every third in weeks 4 to 8, then a weekly summary. Notes are always available on request after week 1.

**Less is shown:**
- The first week: nothing at all.
- A rough rating: "Sounds like that one was hard. You don't need my notes on top of it."
- After a lapse.
- On real-world reports, which get no analysis, ever.
- In Talk, ever.
- When "Off the record" is on.

**Pattern** (around 10+ sessions in) is three plain sentences with "Sounds right / Not really", then "What I can't see": tension, swapped words, how a conversation felt. Before that: "Too early to say." There's no heat map.

**Progress order.** What you did comes first, because that's the headline: real things, predictions, comebacks, kept lines. Then a single weekly line for "How much you held back", which is the closest number to the app's real goal. The stutter self-rating is one tap below, on purpose. Both use a fixed 0 to 9 axis, one color, a table view, and the line "It moves around, and that's normal."

---

## 8. Being a person who stutters using this

| Moment | What the design does |
|---|---|
| **Shared apartment, on a bus** | "Can't talk here" is on Today, always. A no-voice session takes 3 minutes (mouth lines, run the situation in your head, reread a kept line) and counts the same toward the week. It says plainly that it keeps the habit and doesn't replace saying it out loud. Type instead is on every screen with a partner. Reading screens have the no-voice path instead, since typing a script practices nothing. |
| **Mic anxiety** | Permission is asked just in time, after plain promises: it listens when you tap, silence never stops it, audio isn't kept, Talk is never reviewed, you can erase everything. Setup needs no voice. |
| **A hard day** | "Rough day" offers one minute out loud, no-voice, Talk with no notes, or nothing today. None of them is recorded as a bad day. |
| **Would rather type** | Talk and Rehearsal both take typed turns, and all reports are tap-first. Typed turns get no speech analysis. |
| **A long block mid-recording** | Nothing moves in response. No waveform, no timer, no live text. The dot is on its own slow orbit. It's not a breathing ring: the old "breathe" animation implied "take a breath". |
| **Misread transcript** | Closed by default, blames the software, gives a one-tap way out, and the turn is dropped from the pattern. |
| **First-run trust** | Says what it is not: not therapy, no fluency promise, no grade. States where audio and words go. A what's-stored screen, and a real delete. |
| **Feeling exposed on a lock screen** | Cue text is written by the person and never mentions speech. |
| **Voice partner** | Normal speed. The old 0.95 rate is removed, since slowing down *for* someone is a comment. Captions always, voice can be off. |
| **Serious distress** | Talk and the coach need a path for self-harm or crisis disclosures, pointing to 988 and a professional, with no canned deflection. Social anxiety rates of 22 to 60 percent in the dossier make this foreseeable. Not designed as a screen yet; it needs SLP and clinical review. See ENGINE-NEEDS. |

---

## 9. Screens and their states

Each ID is a jump target in the prototype map.

| Screen | Purpose | Other states |
|---|---|---|
| `fr-1` to `fr-8` First run | Word, background, situations, goal, agreement, lapse note, mic trust | Mic declined: continues, and voice screens lead to no-voice. Any situation may stay blank. |
| `today-first` Day one | Three-minute first session, no score | Can't talk here. Later. |
| `today` Today | One plan, one real thing, exits | `today-done`. Returning: two minutes. Empty ladder: suggested first rung. Report ready. |
| `warm` Warm up | Known lines | Listening. Let this one go. Returning: ends after this. |
| `callstart`, `call` Rehearsal | Scenario with listener choice | Every state in section 4. Failure: `state-nohear`. Offline: `state-offline`. Mic blocked: `state-mic`. |
| `rate` Your read | Self-evaluation first | Rough answers route to `review-rough`. |
| `review` | One thing, one next step | `review-quiet` on a no-notes day. `review-rough` after a hard one. `review-detail`. `state-misread`. |
| `nv-1` to `nv-3` No-voice | Keep the day without sound | Works offline. |
| `short`, `soon` | One-minute line. Two-minute warm-up before a real thing. | No-voice exit from `soon`. |
| `ladder`, `ladder-edit`, `rung` | Map of situations | `ladder-empty`. Empty rung. |
| `ch-1` to `ch-4` Set a real thing | What, prediction, how, set | Rehearse first. |
| `rp-1` to `rp-4`, `rp-done` Report | Under 30 seconds | `rp-no`, `rp-no2`, `rp-hard`. |
| `talk` | Conversation, nothing reviewed | Every state in section 4. Voice off. Tab bar hidden during a turn. |
| `progress` | What you did first | `progress-empty`. Sparse data: a list instead of a chart under 4 points. |
| `pattern`, `slp` | Plain sentences, correctable | `pattern-early`. |
| `ci-1` to `ci-5`, `ci-done` Check-in | Said, done, next | Nothing to report: still counts, routes to `ret-1`. |
| `ret-0` to `ret-4` Return | Day 12 message and return | Two-minute exit. Each reason gets its own reply. |
| `settings`, `data` | Controls, notes frequency, off the record, stored data | Erase confirmation. |

**Failure copy always blames the software** and keeps the practice: "I couldn't turn that one into words. That's a limit of the software, not anything about how you spoke. You still did the practice, so it counts." The word "failed" never appears, and neither does raw engine text.

---

## 10. Voice and copy

Onset sounds like a calm adult who respects you. It's brief and specific, and it doesn't perform warmth.

| Do | Don't |
|---|---|
| "That sounds hard." | "We're so sorry you had a tough time!" |
| "3 days practiced. You said 4." | "You missed one day." |
| "This counts if you say it." | "You've got this!" |
| "Rough day?" | "It's okay to have bad days." |
| "I may have misheard." | "You substituted a word." |
| "Logged." | "Amazing work!" |

- First person "I" for the app, "you" for the person.
- No exclamation marks.
- Never: just, fix, cure, smooth, brave, inspiring, journey, overcome, fight, streak, missed, failed, behind, severity. The validated rating item is the one exception ("as severe as it gets"), because the wording carries the validity.
- Use the person's word: stutter, stammer, or neither.
- Technique names only for people whose background uses them.
- Praise behavior only, and rarely. Never praise how speech sounded.
- Don't explain feelings or offer a silver lining.
- All generated text goes through the same banned list.

---

## 11. Accessibility and visual design

- **Look.** Warm paper, one serif sentence per screen, hairlines over cards. Fraunces, Source Sans 3 and IBM Plex Mono are kept, with solid fallbacks. The accent teal is kept, with a warm amber added for real-world items. The neutral moves warmer than the old blue-gray, because the old palette read as clinic.
- **Contrast.** All text pairs are 4.86:1 or better in both themes. The existing dark mode has a real bug: white on `#4fb3c4` is 2.45:1. The new dark accent uses dark text on it. Tokens are in the prototype's `:root`.
- **Red** means a real system failure. It's never used for speech.
- **One-handed.** Primary actions are in the bottom third at 56px. Other targets are 44px or more. The ladder reorders with buttons.
- **Motion.** The only continuous motion is the dot on the ring, 16 seconds per orbit. Reduced motion stops it and leaves a static ring. Transitions are short fades. A reduced-motion toggle is also in Settings.
- **Dark mode** is designed, not inverted, and follows the phone or a Settings choice.
- **Screen readers.** Focus goes to each new heading. Sheets are dialogs that close on Esc. Charts have text summaries and tables. Status changes such as "Still listening." are announced politely.
- **Captions** are always on for the partner, and voice can be off.

---

## 12. Build order, blockers, open questions

**Build order.**
1. Today, agreement, and the five-minute session, with the turn states.
2. Challenge and report-back.
3. Check-in.
4. Gap handling and return.
5. Progress.
6. Pattern, last.

**Cut from v1:** cohorts, delayed auditory feedback, video self-modeling, OASES, %SS calibration.

**Founder test before building cohorts or the Witness further:** six alumni, a weekly group by hand, four weeks. Note what they ask for.

**Blockers.**
1. **Reminders need a platform decision.** The cue is the strongest evidence-backed feature here. Web push on iOS requires an installed home-screen app, so the choice is an installed PWA or a native shell. The dossier also says Android matters.
2. **The privacy copy is only true on one speech path.** See ENGINE-NEEDS section 10. The prototype's copy describes the new local worker, which deletes each clip. But `stt.mjs` tries AssemblyAI first, then OpenAI, then local, so adding a key to `.env` silently sends audio to the cloud, and AssemblyAI's upload is never deleted. The founder needs to choose local first or change the copy. Hosted, audio still reaches our server either way. Do not ship the first-run screen before that.
3. **Accounts, encryption, and deletion.** Today there's one profile file, no auth, and open CORS. Voice-derived speech data is health data in practice.
4. **Legal review before public launch.** Washington's My Health My Data Act has a private right of action and can treat voice recordings as biometric data. The FTC's Health Breach Notification Rule covers non-HIPAA health apps.
5. **SLP review** of drills, challenge copy, and the distress path. "One SLP in the loop" was the dossier's recommendation and it's still unmet.

**Open questions.**
- Does the prediction step help people who stutter? Evidence for it comes from anxiety disorders, not stuttering. The self-compassion evidence comes from eating and procrastination. Both are good reasoning by analogy, not proof. Test with alumni.
- "How much did you hold back?" is my own item and is not validated. The stutter item uses the wording with reliability evidence (Horton 2024). Have an SLP look at it.
- The "partway" detector's real false-hold rate, and whether "one extra tap" stays tolerable. Log held turns and whether the person spoke again.
- Whether "10 of 15 went better" stays helpful or turns into a score. If people start to feel judged by it, remove it.
- Whether the seven-day cadence of the human line is right. Could be fortnightly.

---

## 13. Sources outside the dossier

Everything else, including relapse rates, Andrews and Craig's goals, the expanding schedule, Ingham, Hewat, Lally, implementation intentions, reminders, adaptation effect, hallucinations, and community wants, comes from the Onset Dossier.

- Silverman J, Barasch A. "On or Off Track." *Journal of Consumer Research* 49(6), 2023. doi:10.1093/jcr/ucac029. Barasch summary: https://www.colorado.edu/business/news/2023/04/20/research-streaks-marketing-tech-barasch
- Mohr DC, Cuijpers P, Lehman K. "Supportive Accountability." *J Med Internet Res* 13(1):e30, 2011. doi:10.2196/jmir.1602. https://pmc.ncbi.nlm.nih.gov/articles/PMC3221353
- Craske MG et al. "Maximizing exposure therapy." *Behav Res Ther* 58:10-23, 2014. doi:10.1016/j.brat.2014.04.006. https://escholarship.org/uc/item/5x26t4nd
- Dai H, Milkman K, Riis J. "The Fresh Start Effect." *Management Science* 60(10), 2014. https://faculty.wharton.upenn.edu/wp-content/uploads/2014/06/Dai_Fresh_Start_2014_Mgmt_Sci.pdf
- Sharif M, Shu S. Emergency reserves, *JMR* 54(3), 2017. Considered and rejected for this design; a replication in a diet context failed. https://anderson-review.ucla.edu/emergency-reserves/
- Adams CE, Leary MR. *J Soc Clin Psychol* 26(10):1120-1144, 2007. https://scholars.duke.edu/publication/782823
- Wohl MJA et al., 2010, self-forgiveness and procrastination. https://www.psychologytoday.com/us/blog/dont-delay/200903/self-forgiveness-reduces-procrastination
- Marlatt, abstinence violation effect. https://ojp.gov/ncjrs/virtual-library/abstracts/relapse-prevention-sexual-offenders-considerations-abstinence
- Byrd CT et al., 2017, informative versus apologetic disclosure. *Communication Disorders Quarterly* 45(2):97-106, 2024. https://searchworks.jioinstitute.edu.in/articles/asx__175415773 . Earlier disclosure: https://katalog.lib.cas.cz/KNAV/EdsRecord/edsdoj,edsdoj.0299178172ca43a1949a0313543336eb
- Eloquent pilot, for the competitive baseline (small, uncontrolled, real-world tasks unreported). https://arxiv.org/html/2503.02743v2
- Washington My Health My Data Act overview. https://iapp.org/resources/article/washington-my-health-my-data-act-overview
- FTC Health Breach Notification Rule, amended. https://www.federalregister.gov/documents/2024/05/30/2024-10855/health-breach-notification-rule
