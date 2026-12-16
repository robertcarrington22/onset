# Writing for the practice bank

Onset is an iPhone app for adults who stutter. They pick the starting sounds they find hard, then say lines out loud. Going toward a hard sound, not around it, is the point. These lines will be read hundreds of times by people who notice every word, so they have to sound like things a real adult says.

## File
`server/bank/raw/<sound>.tsv`, UTF-8, one line per row, real tab characters:

    length<TAB>place<TAB>text

- length: 0 = one word, 1 = 2 to 3 words, 2 = 4 to 8 words, 3 = 9 to 15 words, 4 = a short paragraph of 2 to 4 sentences, 20 to 55 words
- place, where you'd say it: order, phone, meet, work, shop, help, doctor, home, out

How many you need is in `target()` in `rules.mjs`. Run `node server/bank/check.mjs <sound>` from the onset folder to see what's short and what was rejected, and why. Write about 10% over.

## Rules
- The first word must START with the sound, by how it is SAID and how it is spelled. The table is SPELLINGS in `server/lines.mjs`: "phone" is f, "city" is s, "know" is n. Never open with a word said differently from its spelling ("one", "hour", "chef", "giant", "sure", "who", "use").
- Put the sound on other words in the line too, while keeping it natural. Never a tongue twister. If it sounds written to show off a letter, throw it out.
- Say-able, everyday American English. Contractions. Ordering, calls, work, errands, plans, opinions, small talk, asking for help, replies, half-finished chat.
- Mix questions, requests, statements and replies. Vary how lines begin: no more than 4 in a length may share their first three words, and don't lean on a few favorite openers.
- Spread the places. At least 25 lines for each place across the file.
- Words (length 0): common words an adult really says, not obscure ones. Vary the vowel after the sound and include blends (pl, pr, st, str, bl, tr). Include names of people, towns, foods, jobs, days and months where they fit.
- Names of people: varied and ordinary, from many backgrounds. No real companies or celebrities.
- Never mention stuttering, speech, voices, fluency, nerves, or practice. Never use: just, fix, cure, smooth, brave, journey, overcome, fight. Nothing sad, medical in a scary way, political, religious, sexual, violent, or about alcohol.
- No digits or symbols. Numbers as words. No exclamation marks, quotation marks or dashes. Curly apostrophes (’); straight ones get converted.
- Lengths 0 to 3 have no period at the end. A question mark is fine. Paragraphs are punctuated normally.

## How to work
Write the lines yourself, by hand, in batches of a few hundred. Do NOT generate them with a script, templates, or slot filling: that makes near copies, and the checker drops those. A script may only append what you wrote to the file.
Run the checker after each batch, read the rejects, and keep going until every length says ok. Then reread a random 60 lines per sound and replace any you'd never say out loud. Finish with `--clean` and one last check.

## Round two: the files already hold lines
The targets in `rules.mjs` have roughly doubled. Add to what's there; the checker compares new lines with old ones, so read the existing file first and go somewhere it hasn't been.

- Append only. Don't rewrite or reorder good rows. Do delete any existing line you'd never say out loud ("Whisks and wooden spoons are where, kitchen aisle?").
- The weakness of round one was stiffness: lines bent out of shape to start on the sound, dropped words ("Coast was cold", "New restaurant near the station"), lists of nouns that share a letter, and the same trick of putting a name first. Aim for lines where you can't tell which sound was asked for.
- New ground: family, kids, pets, neighbors, roommates, travel, cooking, sports, weather, money, school, hobbies, repairs, texts read aloud, voicemails, jokes, disagreeing politely, saying no, changing your mind, telling a short story, small talk in lines and elevators, video calls, presentations, dates, parties.
- Vary shape: some lines start mid-conversation, some answer a question, some are one clause, some are two. Not every line needs a "please" or a "thanks".
- Words (length 0) may stop short of the target if only obscure ones are left. Say so instead of padding.
- Keep any scratch files in a folder named after your first sound, inside your scratchpad. Other writers are working at the same time.
