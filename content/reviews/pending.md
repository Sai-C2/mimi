# Waiting for the second reviewer: 32

Made by `npm run content`. Do not edit.

These items are new or changed since they were last judged. Judge each one as it stands: is the Japanese correct and natural, do the kana and the English match, is exactly one answer right, is the Chinese note true? The whole course is in `sheet.md` for context.

Verdicts: `ok`, `minor` (better changed, note says how) or `fix` (wrong, must change). Answer with a JSON file and merge it with `npm run review:merge -- <file.json>`:

```json
{"reviewer": "model name and id", "date": "YYYY-MM-DD", "items": {"<id>": {"verdict": "ok", "note": "", "textSha": "<copied from the table below>"}}}
```

# Words

## w006 家 (いえ/うち) lesson 1 wago pos=noun
meaning: house, residence
example: 日曜日は家にいます。 | にちようびは いえに います。 | I'm at home on Sunday.
speaking prompt: Someone suggests Sunday. Say you will be at home that day. [used as a prompt]
chinese: 家/家 [jiā] [gaa1] partial: 家 (いえ) is the building or your home. Chinese 家 also means family. Japanese usually says 家族 for family.

## w008 寝る (ねる) lesson 1 wago pos=る-verb
meaning: to sleep
forms: 寝ます / 寝る
example: 十一時に寝ます。 | じゅういちじに ねます。 | I go to sleep at eleven.
speaking prompt: Say you go to sleep at eleven. [used as a prompt]
chinese: 寝/寢 [qǐn] [cam2] partial: Chinese keeps 寝 in words such as 寝室. For sleeping, Mandarin says 睡觉, Cantonese 瞓覺. In Japanese, 寝る is the everyday verb.

## w013 見る (みる) lesson 1 wago pos=る-verb
meaning: to see, to look, to watch
forms: 見ます / 見る
example: テレビを見ますか。 | テレビを みますか。 | Do you watch television?
speaking prompt: Ask a friend whether they watch television. [used as a prompt]
chinese: 见/見 [jiàn, xiàn] [gin3] partial: 見る covers 看 for watching and looking. Reading a book is 読む. To meet a person, use 会う.

## w015 行く (いく/ゆく) lesson 1 wago pos=う-verb
meaning: to go
forms: 行きます / 行く
example: 駅へ行きます。 | えきへ いきます。 | I'm going to the station.
speaking prompt: A taxi driver asks. Say you are going to the station. [used as a prompt]
chinese: 行/行 [háng, héng, xíng] [hang4] partial: 行く is to go, like Mandarin 去. In Cantonese 行 means to walk and is read haang4.

## w020 いる (いる) lesson 2 wago pos=る-verb
meaning: to be, to exist
forms: います / いる
example: 家に猫がいます。 | いえに ねこが います。 | I have a cat at home.
speaking prompt: Tell someone you have a cat at home. [used as a prompt]

## w023 後ろ (うしろ) lesson 2 wago pos=noun
meaning: back, behind
example: 銀行はデパートの後ろにあります。 | ぎんこうは デパートの うしろに あります。 | The bank is behind the department store.
speaking prompt: Giving directions.

## w034 かばん (かばん) lesson 3 wago pos=noun
meaning: bag, briefcase
example: これは私のかばんです。 | これは わたしの かばんです。 | This is my bag.
speaking prompt: Someone asks whose bag this one beside you is. Say it is yours. [used as a prompt]

## w040 静か (しずか) lesson 3 wago pos=な-adjective
meaning: quiet, silent
example: 静かな店ですね。 | しずかな みせですね。 | It's a quiet shop, isn't it?
speaking prompt: Commenting on a small shop.

## w058 勉強 (べんきょう) lesson 4 kango pos=noun, する-verb
meaning: study
example: 毎日日本語を勉強します。 | まいにち にほんごを べんきょうします。 | I study Japanese every day.
speaking prompt: Someone asks about your Japanese. Say you study every day. [used as a prompt]
chinese: 勉强/勉強 [miǎn qiǎng] [] false-friend: Chinese 勉强 is reluctant or to force someone. Japanese 勉強 is study, like 学习. Cantonese reads 勉強 as min5 koeng5.

## w075 電話 (でんわ) lesson 5 kango pos=noun, する-verb
meaning: telephone call, phone call
example: ホテルに電話してください。 | ホテルに でんわして ください。 | Please call the hotel.
speaking prompt: Ask a friend to phone the hotel. [used as a prompt]
chinese: 电话/電話 [diàn huà] [din6 waa6] same: Same word. Spoken Cantonese says din6 waa2. Add する to make the verb: 電話する.

# Dialogues

## d2 Finding a cash machine — Li needs cash and asks a woman in the street. (Polite) lesson 2
d2.line4 Li: この近くに地図はありますか。 | この ちかくに ちずは ありますか。 | Is there a map near here?
d2.q2 What does the woman say about a map? options: There is one inside the station / The department store sells one / There isn't one nearby ANSWER: There isn't one nearby (why: ちずは ありません。)
d2.gap4 家に 猫が ＿。 options: あります / します / います ANSWER: います (why: Animals move by themselves, so they take います.) en: I have a cat at home.
d2.grammar あります and います: あります is for things, buildings and plants. います is for people and animals. The place takes に: 駅の 中に あります. EX: 交番があります。 = There is a police box.; お巡りさんがいます。 = There is a police officer. TRAP: Chinese 有 and 在 do not care whether something is alive. In Japanese you choose by the thing. “There is someone” is 人がいます, not 人があります.

## d3 Buying a bag — Li is choosing a bag in a shop. (Polite) lesson 3
d3.gap4 静か＿ 店ですね。 options: い / の / な ANSWER: な (why: 静か is a な-adjective.) en: It's a quiet shop, isn't it?

## d4 First day at work — Sato shows Li how the working day runs. (Polite) lesson 4
d4.line4 Sato: 食堂で食べます。十二時に食堂に入ります。今日はカレーですよ。 | しょくどうで たべます。じゅうにじに しょくどうに はいります。きょうは カレーですよ。 | In the cafeteria. We go in at twelve. Today it's curry.
d4.line6 Sato: いいえ。毎朝三十分走ります。 | いいえ。まいあさ さんじゅっぷん はしります。 | No. I run for thirty minutes every morning.
d4.q2 What does Sato do every morning? options: Runs for thirty minutes / Takes the train / Drinks coffee ANSWER: Runs for thirty minutes (why: まいあさ さんじゅっぷん はしります。)

## d5 At the hotel desk — Li arrives at a hotel with heavy bags. (Polite) lesson 5
d5.grammar て-form and てください: る-verbs drop る and add て: 見る → 見て. う-verbs: う, つ, る → って (待つ → 待って). む, ぶ, ぬ → んで (飲む → 飲んで). く → いて (書く → 書いて). ぐ → いで (泳ぐ → 泳いで). す → して. Three to remember: 行く → 行って, する → して, 来る → 来て (きて). Add ください to ask politely. Use て to join steps in order: 行って、曲がって ください. EX: ちょっと待ってください。 = Please wait a moment.; タクシーを呼んでください。 = Please call a taxi. TRAP: The small っ and the ん are each a full beat. まって has three beats: ま・っ・て. Hold the pause.

## d6 Last night's anime — Two close friends talk about an anime. (Casual) lesson 6
d6.gap3 今晩 一緒に ＿？ options: 見るだ / 見る / 見るです ANSWER: 見る (why: A casual question is the plain verb alone, with no だ or です.) en: Shall we watch it together tonight? (to a close friend)
d6.grammar Plain forms: Close friends drop です and ます: 見ます → 見る, 見ました → 見た, 見ませんでした → 見なかった. い-adjectives lose です: 面白かった. Nouns and な-adjectives take だ: 大丈夫だよ. だ drops in questions: 本当？ 大丈夫？ A casual question often has no か. The voice rises instead. EX: 見ますか。 = Will you watch it? (polite); 見る？ = Will you watch it? (casual) TRAP: Chinese has no polite verb ending, so it is easy to mix styles. Choose one at the start and keep it. Jumping from 見る to 見ます sounds suddenly distant.

## d7 Playing a game together — Li phones Mai while she is playing a game. (Casual) lesson 7
d7.q2 What do we learn about the brother? options: He is not married, and he plays alone / He is married, and his wife is very good at it / He is married, and his wife is bad at the game ANSWER: He is married, and his wife is bad at the game (why: けっこんして いる means already married. とても よわい is about his wife.)

## ta Dialogue A — Two short scenes. First a phone call, then a conversation between friends. (Polite, then casual) lesson 7
ta.line4 Station staff: 分かりました。黒い、小さいかばんがありますよ。 | わかりました。くろい、ちいさい かばんが ありますよ。 | I understand. We have a small black bag here.

## tb Dialogue B — Two short scenes. First a phone call, then a conversation at home. (Polite, then casual) lesson 7
tb.line7 Sister: 電話、終わった？ | でんわ、おわった？ | Have you finished your call?
tb.line9 Sister: 本当？じゃあ、お母さんに言うね。お母さんは今、買い物をしているよ。 | ほんとう？ じゃあ、おかあさんに いうね。おかあさんは いま、かいものを して いるよ。 | Really? Then I'll tell Mum. She's out shopping now.
tb.q8 What does his sister want to know first? options: What the time is / Who is coming / Whether the call is over ANSWER: Whether the call is over (why: でんわ、おわった？)
tb.q9 What is their mother doing now? options: Sleeping / Shopping / Cooking ANSWER: Shopping (why: かいものを して いるよ。)

# Minimal pairs
voicing-7: たく 炊く "to cook (grains, e.g. rice)" vs だく 抱く "to embrace"
nasal-5: きねん 記念 "commemoration" vs きんえん 禁煙 "quitting smoking"
nasal-7: かだい 課題 "assignment" vs かんだい 寛大 "tolerant"
ra-na-2: つら 面 "face, mug" vs つな 綱 "rope"
ra-na-7: ラマ ラマ "llama" vs なま 生 "raw"

# textSha

| id | textSha |
|---|---|
| w006 | 1be1a82f3f8d98e6cb9ca243bc241992343ae981bc468f3fcfdd147c2c6a0ffd |
| w008 | 41bfda24eee749190b0785c7cdb07f117adbf366b06de0774527fd51133b4ddf |
| w013 | 1de356860aadb0932134f93a758214e6ed80f6a8c8a7d10acdecfa55e5d44383 |
| w015 | 258b691eecbf33837f01ff54985e5679fddc904132183a2014f461f8b386247e |
| w020 | 34918dcd9e44d254eb70a898b377abef2afc470a9918ff212017cfb77acdac29 |
| w023 | 4996b5aa3cd8ef65c6a9473696094823125f674676119e6ddca7301092deae41 |
| w034 | 143c1ec442a1909e95b15f4b55b0c9b3986a2c1252cde22c36ce9f90d4e04895 |
| w040 | 839a652d1965790b1a8cbb9d6b4b1d4606cf4c51abdc1586425b751f9b291965 |
| w058 | ffb1c32959ca05ca26e2748aec5e6397e4fc80585490ddc11c3ed44be4a95806 |
| w075 | d4f2b1977fde98eadb12555459470a77f03e357307ba2d84a79bcdda4714cef3 |
| d2.line4 | d44116be49de7a77942ae23b59438f788703734ec48a029bf0db229aafeed452 |
| d2.q2 | 3feb6936887a06532578dee8bbd86198b713b1dffdfd60aacc255f9cfd2d80a2 |
| d2.gap4 | 41fd705169b1c698a771e1941da5439f59fb0c7352bb06bc90bffe4c4cae2228 |
| d2.grammar | 89c376907f2f57666e7b4c92960698cddb1cf89acb58617a5cdb19d55ea99412 |
| d3.gap4 | 5fef5396e2bc525ece604d068aaf24804e30e8f35463cc7146298856fa988130 |
| d4.line4 | 8a2b2e249e96a8aa168dc83b98a83d8ee9cc045f912c40b3bf6dc6037153f968 |
| d4.line6 | 28b02c75c645f10f5b59692c37b3670833ab92edba74759f30fec6b26f52022d |
| d4.q2 | 409c3f30540548a735684f4245bc51430189c55beeac1d88cb0d1dd7afee5195 |
| d5.grammar | 7c37906cf06db0ebc3d59becfb2b416151b6205013e1b568b6d8fe0351dfb8be |
| d6.gap3 | e0060f5e5c2ec9ba8f0d40ddc1d374b6bc1903add12b6d8aae33d9ec6ef7715b |
| d6.grammar | 9c6ab546fc3afc3a9e63623ecb17145d53c6b6ef9fc61ea142a330a2c52a75cc |
| d7.q2 | 5f4652b277e51af16ce9ab12bd98b3a12ae0f1494fb3aceefdca4aff136d93cd |
| ta.line4 | 602a5be21d16934f34aaf6c4154ec535aea11f4a372a79950426eec7f3ecfc0d |
| tb.line7 | 8cd75e556919472f37f8791777bf7a5d770da4e13116dc345210e9604635c70a |
| tb.line9 | d10047f1e0984e800a027945f79ed325079e77165b274be3deab6bbfb7a14098 |
| tb.q8 | 4a84df75bc712275ece1e9e3477a049505bf58c39c08ecfb078df006ae163123 |
| tb.q9 | 627d376ed2187e672fa175a08b2dbc4a862d3d4ffa20a429ccbc68347fcd06bf |
| voicing-7 | ea018f8db78d438f6c935ef17bb6d5e70e7606bfd560b95ffcf325e76b13d797 |
| nasal-5 | 91e21699bdf037ccd15ebf7807b33b7f7b6ff7af679de78392d76cf32507ca2f |
| nasal-7 | 5e39e7046be1782825565088037fa72ca0e67baa3ef51913935646a8db06e6d2 |
| ra-na-2 | 1c9189e5f84c74619e1c1c3a32a0b51ef93a57ca2e7421a93b89556ccf14a47d |
| ra-na-7 | c4ebeba24901607edd6ecc974d23b736d61f67ddbcd11d10250c9ad7edbd9f31 |
