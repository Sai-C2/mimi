# Sound test

A blind listening test for the owner's iPhone, 29 December 2026. The owner still hears choppy sounds in Mimi through the iPhone speaker, while the same voices sent as plain files were never called choppy. The page plays four words in several ways, in random order, so the ratings show whether the clips or the player are at fault. It is published as a private page, not as a part of Mimi.

| Way | What it is |
|---|---|
| `file` | the clip, played directly by a new `<audio>` element |
| `mimi` | Mimi's own player (`src/platform/audio.ts`, bundled into `player.js` by `npx esbuild dev/sound-test/engine.ts --bundle --format=iife --target=safari16 --outfile=dev/sound-test/player.js`) |
| `chime` | the same, after the right-answer sound |
| `pad` | a WAV like Mimi's, with 0.7 s of silence before and 0.5 s after the word (Mimi has 0.1 s and none) |
| `clean` | as `pad`, at 48 kHz and with `preservesPitch` off |
| `original` | the untouched recording, only its volume matched |
| `broken` | three gaps of 45 ms cut in, to learn what "choppy" means to the listener |

Read-outs: `mimi` worse than `file`: the player. `pad` better than `mimi`: the speaker wakes or stops too late. `clean` better than `pad`: sample rate or speed control. `chime` worse than `mimi`: the change between two players. `file` choppy but `original` smooth: our encoding. All of one word choppy: that recording or voice.
