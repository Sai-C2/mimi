# Voices

**Nobody has listened to the sounds of the app yet.** The owner heard one short sample of two of the voices. Everything below was measured by `tools/voice/voices.ts` from VOICEVOX Engine 0.27.0 (reported version 0.27.0, eight voice libraries). The owner picked this bright manner from that sample of `f1` and `m1` in a dialogue; the other six were chosen to match and were not in the sample. Numbers can show that voices differ. They cannot show that a voice sounds natural or pleasant.

## Result

Five separate speakers are available for the minimal pairs. Four train the ear (`f1`, `f2`, `m1`, `m2`). The fifth (`held`) is used only for the day 0 and day 15 pair tests. Three more speak only in the two unseen dialogues.

| Key | Engine name | Style id | Speaker uuid | Median pitch (Hz) | Pitch spread (semitones, SD) | Speed (morae/s, pauses out) | Raw loudness (LUFS) | Melody | Use |
|---|---|---:|---|---:|---:|---:|---:|---:|---|
| `f1` | 春日部つむぎ, ノーマル (female) | 8 | `35b2c544-660e-401e-b503-0e14c635303a` | 363 | 3.2 | 8.2 | -22.2 | 1.15 | training |
| `f2` | 猫使アル, うきうき (female) | 57 | `00a5c10c-d3bd-459f-83fd-43180b521a44` | 263 | 3.9 | 8.4 | -22.5 | 1 | training |
| `m1` | 玄野武宏, 喜び (male) | 39 | `c30dc15a-0992-4f8d-8bb8-ad3b314e6a6f` | 206 | 3.2 | 9.6 | -24.2 | 1.15 | training |
| `m2` | 青山龍星, 喜び (male) | 83 | `4f51116a-d9ee-4516-925d-21f183e2afad` | 97 | 5.1 | 8.1 | -23.3 | 1 | training |
| `held` | 夜語トバリ, 明るい (female) | 119 | `d3be2066-205b-47f6-8818-1d93a9ca9cef` | 246 | 3.4 | 7.7 | -22.7 | 1 | held-out test voice |
| `ta1` | 東北ずん子, ノーマル (female) | 107 | `80802b2d-8c75-4429-978b-515105017010` | 340 | 2.9 | 7.3 | -23 | 1.15 | test dialogues only |
| `ta2` | WhiteCUL, たのしい (female) | 24 | `67d5d8da-acd7-4207-bb10-b5542d3a663b` | 338 | 2.7 | 7.6 | -23.7 | 1.15 | test dialogues only |
| `ta3` | 白上虎太郎, ふつう (male) | 12 | `e5020595-5c5d-4e87-b849-270a518d0dcf` | 169 | 3.6 | 7.6 | -23.2 | 1 | test dialogues only |

Same 6 sentences for every voice, engine defaults, before level matching. Melody is how much Mimi stretches the rise and fall of sentences; the words of the pair tests keep the engine's own. Shipped clips are all brought to about −18 LUFS.

## Are the five different enough?

- 8 speakers, 8 different speaker uuids. The five pair voices are five separate voice libraries, not styles of one.
- Pitch of the five: f1 363 Hz, f2 263 Hz, m1 206 Hz, m2 97 Hz, held 246 Hz.
- Closest neighbour by pitch: f1 and f2 5.6 semitones; f2 and held 1.1 semitones; m1 and held 3.1 semitones; m2 and m1 13 semitones; held and f2 1.1 semitones.
- One voice compared with itself on other sentences differs in voice colour (average spectrum shape, 18 bands, 200–8000 Hz, level removed) by 1.7–2.6 dB.
- All pairs by voice colour, closest first: m1 / m2 3.6, f2 / m2 4.5, m2 / held 4.5, m1 / held 5.1, f2 / held 5.1, f2 / m1 5.9, f1 / m1 7.3, f1 / held 7.6, f1 / m2 8.3, f1 / f2 8.4 dB.
- Speed runs from 7.3 to 9.6 morae per second. `m1` speaks Li's lines in every dialogue, at 9.6. Sentences stay at the natural 1.0 speed, single words are said at 0.70 to 0.82, and each dialogue line also has a 0.75 version.
- `held` is a female voice. The held-out test therefore checks a new speaker, not a new gender.

## Still open

- A person should listen to all five and confirm they are clear and sound like different people.
- They are synthetic voices. The spec (section 4) already calls this a compromise.
