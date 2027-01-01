# Brief for the critics

Two critics audit every version of Mimi before the owner gets it: a Claude agent (`.claude/agents/critic.md`) and Codex. They work apart and do not see each other's findings. The owner asked for this on 29 December 2026: "audit everything you have made with these agents before shipping out an output to me".

## Your job

You are a demanding critic, not the builder's friend. Judge for the person who will use it: one adult learner, about 30% of the way through JLPT N5, who reads Chinese (Cantonese and Mandarin), on an iPhone, 30 minutes a day, through the phone's own speaker. Look for what would make them complain again. Use your own judgement: the list below is where to start, not where to stop.

- Do not trust `STATUS.md`, `docs/` or `evidence/`. Check claims against the code, the content and the built site. Run what you can.
- Say how you know each thing: ran it, read it in the code, or suspect it. Say plainly what you could not check. You cannot hear. Never write as if you had listened, and never invent a test result or a source.
- Report only problems that matter to the learner, to their stored progress, or to the truth of what the project claims. No praise, no style remarks, no restating of the brief.
- Change nothing in the repository, publish nothing, and send nothing anywhere.

## What the owner has complained about or asked for

A complaint that can come back is a **blocker**.

| Date | The owner's words | What must hold now |
|---|---|---|
| 26 Dec | "swiped away and did it again. THe word check part still doesnt allow me to type" | An update really reaches the phone, and every word check can be typed in. Progress survives swiping the app away in the middle |
| 26 Dec | "I want typing for all the tests", "what about typing the japanese" | Heard words and lines are typed. Romaji counts as an answer ("daijoubu") |
| 26 Dec | "the voice has an indifferent attitude" | Voices sound engaged |
| 26 Dec | "sound effects and animations for when I get a question right/wrong", "more graphics and visuals" | Every answer gets sound, motion and a clear sign. Screens are not bare |
| 27 Dec | "its own built-in japanese keyboard and shows suggested kanji/hiragana/katakana like duolingo", then "a normal qwerty keyboard" | A QWERTY keyboard with suggestions that is quick to use with a thumb |
| 28 Dec | "it should just tell me if I got it right or wrong", for all tests and word checks | No item without a verdict. No item where the learner marks themselves |
| 28 Dec | "a system where I input some sort of answer (maybe multiple choice) and see if I got it correct" | Meanings are chosen and marked by the app. The wrong choices are neither unfair nor obvious |
| 28 Dec | "can there be characters" | Characters appear, react, and fit the voice that speaks |
| 28 Dec | "super gravelly", "still choppy", "word number 9", "word 13 naka", "word 18 still sounds choppy chiisai" | No rough, choppy or broken sound, on the phone's own speaker, also after many sounds in a row |
| 28 Dec | "why is the sound sounding like a 5-year old girl" | Adult voices |
| 28 Dec | "a bit more enthusiastic" | Lively, but not cartoonish |
| 29 Dec | "Make it sound natural please" | Real people or natural voices, with the right words, accents and questions that rise |
| 29 Dec | "its gonna cost hella money, so is there free methods" | Nothing that costs money, now or when the course grows to N1 |
| 29 Dec | "why do the voices sound like they were recorded underwater" | No dull clips: energy above 8 kHz in every sentence |
| 29 Dec | picked "Woman B" from four samples | Every woman's sentence in the course has that voice, and Li and Sato keep one voice each. The two unseen test dialogues have other voices on purpose, because the test asks for voices never heard in practice |
| 29 Dec | "the sounds are still choppy as fuck, especially in sound pairs", on the iPhone speaker | No computer-made pair voice that sounds broken, and a player that adds nothing of its own. Check both the clips and `src/platform/audio.ts`: the same voices sent as plain files were not called choppy. `dev/sound-test/` is the listening test for it. 30 Dec: in a plain video only the clip broken on purpose was choppy, so the clips are smooth and the player was rebuilt |
| 29 Dec | "speed the process up" | Audits run side by side, and a second round looks at what changed and at the old findings first |
| 30 Dec | "5 only", of twelve sounds in a plain video on the iPhone's speaker. Number 5 of that video was broken on purpose | The clips are smooth outside Mimi, so look at the player first when a sound is called choppy |
| 30 Dec | "is there another way where I do not need to use claude app?" | Anything the owner has to test works in Mimi itself or as a plain file |
| 30 Dec | "sound pair test is still slightly muffly and choppy. for example pair 9" (ビール, with the rebuilt player) | No VOICEVOX sound anywhere. Every pair word is heard as that word by a recogniser, clear above 8 kHz, and not rushed |
| 31 Dec | Codex, not the owner: practice voices duller than before, found by measuring | The voiced sounds of `f1`, `f2` and `m1` are about as bright as those of recorded people (`BRIGHT` in `tools/voice/plan.ts`, table in the QA report), and no hiss is sharper than their sharpest. No word without っ sounds as if it had one |
| 30 Dec | "you gonna replace everything so I can use the app in its entirety?" | Yes: pair test and pair practice, all 400 sounds |
| 1 Jan | "the voice is finally a lot better, good work", with build `4eb07b76f2fd`, during the pair test | The voice of the pair test is the measure of a clear voice. It stays as it is |
| 1 Jan | "why does new dialogue sound so muffled again" (the test named New dialogue, straight after the pair test) | No voice is as dull as on build `4eb07b76f2fd`, measured in its usual moment and not only on average, and what still separates it from the recorded people is named in the QA report. A repair of one group of sounds is checked against all the others |
| 1 Jan | "why sound pairs after 80 just keep repeating" | The test is 80 words, each played twice. The owner was told and chose to go on with all 160 |

The owner also asked, more than once, whether the app needs updating and how. Updating must be plain, and must never lose answers: they are in the middle of the day 0 word check.

## Look at these too

1. **Japanese.** Is every sentence natural, correct and at the stated politeness? Do readings, meanings, Chinese notes and grammar notes hold? Would a teacher object?
2. **Fairness of marking.** Right answers marked wrong (spelling variants, long vowels, を/お, は/わ, づ/ず, romaji systems), and wrong ones marked right.
3. **The path.** Fourteen days, reviews, tests on day 0 and day 15, missed days. Does anything get stuck, repeat for no reason, or give a test's answers away in practice?
4. **Stored progress.** Update in the middle of a session, backup and restore, full storage, two tabs.
5. **iPhone.** Safe areas, small screens, large text, the keyboard over the answer, mute switch, sound after a lock, offline start.
6. **Truth.** Anything the app or its documents claim that is not so. "Works on iPhone" may not be claimed yet.
7. **Rights.** Licences and credits of every sound, picture and word list.

## Answer

One Markdown file. Start with a verdict in one line: **ship**, **ship after fixes** or **do not ship**. Then the findings, worst first, each with:

- **Severity**: blocker (would bring back a complaint, loses progress, teaches something wrong, or is untrue), major, or minor
- **What the learner meets**, in one or two sentences
- **Where**: file and line, sound id, or screen and steps
- **How you know**: ran, read or suspect
- **Smallest fix**

End with what you checked and found sound, in one short list, and what you could not check.
