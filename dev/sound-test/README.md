# Sound test

A blind listening test for the owner's iPhone, 29 December 2026. The owner still hears choppy sounds in Mimi through the iPhone speaker, while the same voices sent as plain files were never called choppy. The page plays five words in several ways, in random order, so the ratings show whether the clips or the player are at fault. It is published as a private page, not as a part of Mimi.

| Way | What it is |
|---|---|
| `file` | the clip as it is in Mimi (MP3), in a new `<audio>` element |
| `wav` | exactly the WAV that Mimi's player makes of the clip (24 kHz, 0.1 s of silence first), in a new element |
| `mimi` | Mimi's own player (`src/platform/audio.ts`, bundled into `player.js`: `npx esbuild dev/sound-test/engine.ts --bundle --format=iife --target=safari16 --outfile=dev/sound-test/player.js`) |
| `chime` | the same, after the right-answer sound |
| `pad` | as `wav`, with 0.7 s of silence before and 0.5 s after the word |
| `clean` | as `pad`, at 48 kHz and with `preservesPitch` off (two changes at once) |
| `original` | the recording before our processing, at the clip's loudness and with its silences. The loudest peaks of `naka` are softened to make that fit, so `naka` alone proves nothing here |
| `broken` | three gaps of 45 ms cut in, to learn what "choppy" means to the listener |
| `row` | `mimi` again, six sounds in a row at the end |

Two pair words (an everyday voice and the test voice), two recordings of people, one made voice. `make-sounds.py` makes the files.

These are clues, not proof. `wav` worse than `file` points at the change to WAV, `mimi` worse than `wav` at the shared player, `pad` better than `wav` at the silence around the word (a speaker that wakes late or stops early), `clean` better than `pad` at the sample rate or the speed control, `chime` worse than `mimi` at the change between two players, `row` worse than `mimi` at wear over several sounds. `file` choppy but `original` smooth points at our processing. All of one word choppy points at that recording or voice.

`make-video.py` made the plain video of 30 December (`choppy-sound-test.mp4`). Numbers 1, 6 and 9 are recordings of people that are not in the app. They come from the two collections the app credits: Kanji alive (CC BY 4.0) and Tofugu and WaniKani (CC BY-SA 4.0). So do 3, 5 and 8. The other six are the computer voices of the app (VOICEVOX and Irodori-TTS, see the README of the project).

One answer per word and way is little: only large, repeated differences count, and a second run settles the rest. Each answer names the visit it was given in: a `row` broken by a reload does not count as a row. A chime only counts where the log shows that it ended. The page does not run inside the installed app, so "all smooth" means only that the fault was not reproduced here.
