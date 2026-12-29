# Mimi

Mimi (耳, "ear") is a Japanese listening app for one learner. It runs from the iPhone Home Screen. After its first download it is built to work without a connection: Settings, Offline use then says "Ready". This was tested in Chrome on a computer and is **not confirmed on an iPhone yet**. The learner already reads Chinese, so kanji stays hidden until the ear has done its work.

This is the pilot: 100 words, 7 dialogues, 40 minimal pairs, two unseen test dialogues, 14 sessions of 30 minutes. The rules are in [SPEC.md](SPEC.md).

| Document | What it is for |
|---|---|
| [STATUS.md](STATUS.md) | Where the work stands and the next action |
| [IPHONE-CHECKLIST.md](IPHONE-CHECKLIST.md) | What the owner checks on the phone |
| [docs/TRACEABILITY.md](docs/TRACEABILITY.md) | Each requirement, its code, its evidence, and what is missing |
| [docs/QA-REPORT.md](docs/QA-REPORT.md) | What was tested, with results and known limits |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Choices made where the spec was silent or contradicts itself |

**Not done yet:** nobody has run the iPhone checklist, no person has listened to the audio, and no native speaker has checked the sentences. "Works on iPhone" may only be written after the owner has run the checklist.

## Setup

You need Node 22.13 or newer. The browser tests need Google Chrome at `/usr/bin/google-chrome`. Building or verifying audio needs `ffmpeg`.

```sh
npm ci
npm run dev
```

`npm run dev` prints a local address. In a normal browser tab you only see the install page. That is intended: a tab and the Home Screen app keep separate storage, so studying in a tab is blocked. To look at the screens on a computer, open `/dev/screens.html` or `/dev/session.html` on the dev server. Those pages use sample data and are not part of the build.

## Build and test

| Command | What it does |
|---|---|
| `npm run check:content` | Checks the finished course and its audio against the dictionary excerpts |
| `npm run typecheck` | Type check only |
| `npm run build` | Content check, type check, site build, then the service worker with a hash of every file. Output in `dist/` |
| `npm run preview` | Serves `dist/` at port 4173 |
| `npm test` | Unit and simulation tests, including 365 simulated days |
| `npm run test:sim` | Prints the workload figures of the simulation |
| `npm run e2e` | Runs the build in Chrome: install gate, baseline, two full sessions, typed answers, speaking, the day 15 tests, backup. Writes screenshots to `evidence/screens/e2e/` |
| `npm run voice:verify` | Measures every sound file. Writes `evidence/audio/report.json` |
| `node tests/offline/update.mjs --dist dist` | Offline and interrupted update test on the finished build. Without `--dist` it uses a small sample site |

Run `npm run build` before the last three browser and update checks. One script or size at a time: `npm run e2e -- session-a`, `E2E_SIZE=375x667 npm run e2e`.

Before publishing an update, check that stored progress survives it: `git archive gh-pages | tar -x -C <empty folder>`, then `npx tsx tests/offline/upgrade.ts <that folder>`.

Chrome on a computer cannot show that something works on an iPhone.

## Where things are

| Path | Content |
|---|---|
| `content/source/` | Words, dialogues, notes, pairs and voices, written by hand. Edit here |
| `content/reference/` | Excerpts of the dictionaries that the checks use |
| `content/reviews/` | Second-model review of the sentences |
| `public/course.json`, `public/a/`, `public/audio-manifest.json` | Generated. Do not edit |
| `src/lib/` | Scheduler, session clock, scoring. No screen or storage code |
| `src/app/`, `src/platform/`, `src/sw/` | State, storage, audio, recording, backup, offline |
| `src/screens/`, `src/ui/`, `src/styles/` | Screens |
| `tools/` | Content, voice, icon and service worker builders |

## Change the content

1. Edit files in `content/source/`.
2. If you added a word or a kanji, refresh the dictionary excerpts (next section).
3. `npm run content` writes `public/course.json`.
4. `npm run check:content -- --no-audio-yet` checks the text while the audio is still old.
5. `npm run voice` makes the sounds that changed.
6. `npm run voice:verify`, then `npm run build`.

Every changed sentence, question, note and pair needs a new verdict from a second model. It must not be the model that wrote the course. `npm run content` writes what is waiting to `content/reviews/pending.md`. Give that file to the reviewer and add the answer with `npm run review:merge -- <file.json>`. `npm run build` fails while something is waiting or a fix is open, so step 6 comes after the review. The step 4 check fails for the same reason.

### Dictionary excerpts

The full datasets stay outside this repository. Download these exact versions, unpack them and pass their paths:

| Data | Source | Variable points to |
|---|---|---|
| JMdict, KANJIDIC2 | PyPI `jamdict-data` 1.5 (compiled April 2021) | `JMDICT_DB`: `jamdict.db`. Unpack `jamdict.db.xz` if it is not there |
| CC-CEDICT | npm `cedict-json` 1.3.20251213 | `CEDICT_JSON`: `package/cedict.json` |
| Unihan | npm `@mandel59/mojidata` 1.9.3 | `UNIHAN_DB`: `package/dist/moji.db` |
| N5 word list | GitHub `jamsinclair/open-anki-jlpt-decks`, commit `1ad66734` | `N5_CSV`: `src/n5.csv` |

```sh
JMDICT_DB=… CEDICT_JSON=… UNIHAN_DB=… N5_CSV=… npm run refs
```

### Audio

The sounds come from three places. `npm run voice` cuts, levels and saves them all, and makes only what changed.

| Sounds | Source |
|---|---|
| 77 words | Recordings of people, in `content/source/recordings/` |
| All sentences and dialogues, the unseen dialogues and 23 words | Made with Irodori-TTS v5 Small. The finished takes are in `content/source/speech/`, the samples that fix each voice in its `voices/` folder |
| Sound pairs | VOICEVOX Engine 0.27.0, at `http://127.0.0.1:50021` or `VOICEVOX_URL`. Voices in `content/source/voices.ts` |

Recordings and takes need no engine. For a changed pair, start VOICEVOX and keep version 0.27.0, because the day 15 test must sound the same as day 0:

```sh
docker run --rm -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-ubuntu24.04-0.27.0
npm run voice -- --plan    # lists what would be made
```

For a new or changed sentence, `tools/voice/irodori.py` makes takes on an ordinary computer and `tools/voice/listen.py` measures them. The top of each file says how. Then listen yourself: no script can judge whether a voice sounds natural.

### Pictures

`npx tsx tools/pictures/build.ts <folder of the npm package @iconify-json/fluent-emoji-flat 1.2.6>` writes the pictures named in `src/ui/pictures.ts` to `public/p/`. Everything else is drawn in code: people in `src/ui/Person.tsx`, places in `Scene.tsx`, the 14-day path in `Journey.tsx`.

## Put it online

Upload the **content of `dist/`** after `npm run build`. Two rules:

- **Change nothing in `dist/` after the build.** The phone checks every file against its hash and refuses a changed one. Turn off anything at the host that rewrites pages, such as Cloudflare Web Analytics, minifying or e-mail protection.
- **Keep one address.** Progress belongs to the address. A new address starts empty. To move, save a backup at the old address first and restore it at the new one.

The site works at the top of a domain and in a folder such as `/mimi/`. Whoever has the address can open the site. Progress and recordings stay on the phone, unless the owner saves a backup file. The app contacts only its own address: to load itself, to look for updates and to fetch missing files.

**The host is GitHub Pages.** The source is on `main` of `Sai-C2/mimi`, the finished site on `gh-pages`, and the address is <https://sai-c2.github.io/mimi/>. A push to `gh-pages` publishes it. To put a new build online:

```sh
npm run build
git worktree add ../mimi-pages gh-pages
cd ../mimi-pages && git rm -rq . && cp -r ../mimi/dist/. . && touch .nojekyll
git add -A && git commit -m "Mimi build" && git push origin gh-pages
```

Keep the empty `.nojekyll` file on that branch. After uploading, open the address in Safari and start the iPhone checklist.

## Update during the pilot

1. Fix bugs only. Do not add features, and do not change the pairs or the two test dialogues between day 0 and day 15.
2. Never reuse or renumber a word id. A removed word is suspended on the phone, not deleted.
3. Test, build and upload to the same address.
4. On the phone: open Mimi on Wi-Fi. It downloads and checks the new version while the old one keeps running. Settings says when it is ready. Close Mimi completely and open it again. Progress stays.

**To test an interrupted update on the phone,** a normal update is too quick to interrupt. Make a large one:

```sh
npm run build
head -c 20000000 /dev/urandom > dist/update-test.bin
npx tsx tools/build/service-worker.ts dist
```

Upload it, run row 18 of the checklist, then build and upload again without the test file. This recipe has not been tried on a phone.

## Licences

The credits page in the app (Settings, Credits and licences) lists every source, and "Full licence texts" there opens [public/notices.txt](public/notices.txt), which is stored offline with the app. A public site counts as sharing, so keep both. After an update of a package or a data source, update the texts in that file from the real licence files.

| Part | Terms |
|---|---|
| JMdict and KANJIDIC2 data (EDRDG), from `jamdict-data` 1.5, compiled 17 April 2021 | CC BY-SA 4.0. That package names CC BY-SA 3.0, the version of its time. The [present statement of the EDRDG](https://www.edrdg.org/edrdg/licence.html) says 4.0 and replaces the earlier ones. It also asks apps to have a way to update the data regularly. Here that is "Dictionary excerpts" above, by hand. The data is from 2021 and has not been updated yet |
| CC-CEDICT data | CC BY-SA 4.0 |
| Course data derived from them (`public/course.json`, `content/reference/`) | CC BY-SA 4.0 |
| Unihan data | Unicode License v3 |
| N5 word list | The repository `open-anki-jlpt-decks` is MIT. Its README says that the words go back to decks from tanos.co.uk, through `chyyran/jlpt-anki-decks`. That site is by Jonathan Waller. We found no terms on it. Another repository, [JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary), says he released the lists under Creative Commons BY, without a version. We could not confirm that. The list is a community estimate, not an official one |
| 114 word recordings (`content/source/recordings/`, and the files made from them) | Names ending in `-kw` and `-km`: Kanji alive, CC BY 4.0. Names ending in `-tm`: Tofugu and WaniKani, CC BY-SA 4.0, also for our trimmed versions. All were trimmed, evened in loudness and saved as MP3. [index.json](content/source/recordings/index.json) names the original file of each one |
| Sentences, dialogues and 23 words (`content/source/speech/`) | Made with Irodori-TTS v5 Small by Aratako, MIT. The voices were made from written descriptions, not from a real person |
| Sound pairs | Terms of VOICEVOX and of each voice library. The credit "VOICEVOX:" with the name of each voice is required. A company must ask the owner of 青山龍星 before using that voice |
| Pictures (`public/p/`) | Fluent Emoji by Microsoft, MIT. People, scenes and the journey were drawn for Mimi |
| Irodori (Japan Foundation) | Cited by page only. No text is copied |
| ts-fsrs, Preact, idb | MIT, MIT, ISC. WanaKana (MIT) is used only by a browser test and is not in the app |

The code itself has no licence file yet. The owner decides that.
