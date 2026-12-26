# Voices

**No human has listened to these voices yet.** Everything below was measured by `tools/voice/voices.ts` from VOICEVOX Nemo Engine 0.26.0 (reported version 0.26.0, voice library 0.17.0). Numbers can show that voices differ. They cannot show that a voice sounds natural or pleasant.

## Result

Five separate speakers are available for the minimal pairs. Four train the ear (`f1`, `f2`, `m1`, `m2`). The fifth (`held`) is used only for the day 0 and day 15 pair tests. Three more speak only in the two unseen dialogues.

| Key | Engine name | Style id | Speaker uuid | Median pitch (Hz) | Pitch spread (semitones, SD) | Speed (morae/s, pauses out) | Raw loudness (LUFS) | Use |
|---|---|---:|---|---:|---:|---:|---:|---|
| `f1` | 女声1 (female) | 10005 | `abccafa5-174f-44d8-b70c-c41eebb3061c` | 219 | 2.7 | 8.1 | -21.7 | training |
| `f2` | 女声2 (female) | 10007 | `a601bf4a-d986-468d-a394-345f4e1e7ae1` | 247 | 1.8 | 6.8 | -23.3 | training |
| `held` | 女声3 (female) | 10004 | `be15f40d-a95a-4fb3-b298-a59fdd727af1` | 247 | 3.1 | 7.4 | -23.8 | held-out test voice |
| `ta1` | 女声4 (female) | 10003 | `3f98f123-fa9a-4ad0-96ba-2a1bae922433` | 195 | 4.2 | 6.9 | -22.2 | test dialogues only |
| `ta2` | 女声5 (female) | 10008 | `69f71ba4-1c36-406d-a693-8091d60fa952` | 228 | 2.9 | 7.5 | -23.7 | test dialogues only |
| `-` | 女声6 (female) | 10006 | `3490c392-30be-44c2-8379-b77df27fa65e` | 233 | 2.9 | 7.8 | -24.5 | not used |
| `m1` | 男声1 (male) | 10001 | `2171909e-d2d1-4bbb-aa45-442c12732665` | 150 | 3.1 | 9.9 | -22.9 | training |
| `m2` | 男声2 (male) | 10000 | `7ecc7a17-1465-4b22-a3b5-842a110ff55e` | 121 | 3.8 | 8 | -23.6 | training |
| `ta3` | 男声3 (male) | 10002 | `627b3e92-32c5-4c2f-860a-a5553d3d6662` | 129 | 3.3 | 8.7 | -22.7 | test dialogues only |

Same 6 sentences for every voice, engine defaults, before level matching. Shipped clips are all brought to about −18 LUFS.

## Are the five different enough?

- 9 speakers, 9 different speaker uuids. The five pair voices are five separate voice libraries, not styles of one. VOICEVOX Nemo does not name the people behind them.
- Pitch of the five: f1 219 Hz, f2 247 Hz, held 247 Hz, m1 150 Hz, m2 121 Hz.
- Closest neighbour by pitch: f1 and f2 2.1 semitones; f2 and held 0 semitones; held and f2 0 semitones; m1 and m2 3.8 semitones; m2 and m1 3.8 semitones.
- `f2` and `held` have almost the same pitch, so pitch alone does not separate them. Voice colour does: average spectrum shape (18 bands, 200–8000 Hz, level removed) differs by 3.7 dB between them. One voice compared with itself on other sentences differs by 1.1–2.6 dB.
- All pairs by voice colour, closest first: m1 / m2 2.9, f1 / held 3.4, f2 / held 3.7, f1 / m2 4.1, held / m2 4.1, f1 / f2 4.1, f1 / m1 4.1, f2 / m2 4.7, held / m1 4.8, f2 / m1 5.4 dB.
- `m1` is the fastest voice at 9.9 morae per second. It speaks Li's lines in every dialogue. Clips stay at the natural 1.0 speed, and each dialogue line also has a 0.75 version.
- `held` is a female voice. The held-out test therefore checks a new speaker, not a new gender.

## Still open

- A person should listen to all five and confirm they are clear and sound like different people.
- They are synthetic voices. The spec (section 4) already calls this a compromise.
