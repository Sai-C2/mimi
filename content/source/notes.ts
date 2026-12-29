/**
 * Tap-notes: N5-list words that appear in sentences but are not among the 100, plus the few set phrases.
 * written | reading | JMdict sequence number | glosses from ONE JMdict sense
 * "*" in front = not on the open N5 list; the reason must be in SET_PHRASES or COMPOUNDS.
 */
export const NOTE_ROWS = String.raw`
何|なに|1577100|what
*何時|なんじ|1188770|what time
テレビ|テレビ|1080510|television, TV
店|みせ|1582120|shop, restaurant
本|ほん|1522150|book
銀行|ぎんこう|1243490|bank
前|まえ|1392580|in front
私|わたし|1311110|I, me
これ|これ|1628530|this one
この|この|1582920|this
それ|それ|1006970|that
ここ|ここ|1288810|here
そこ|そこ|1006670|there
あそこ|あそこ|1000320|over there
どこ|どこ|1577140|where
どんな|どんな|1009330|what kind of
どう|どう|1008910|how about
いくら|いくら|1219980|how much
あの|あの|1000420|that
切符|きっぷ|1385170|ticket
水|みず|1371260|water
ください|ください|1184270|please
読む|よむ|1456360|to read
ホテル|ホテル|1122650|hotel
ちょっと|ちょっと|1163940|just a minute, for a moment
道|みち|1454080|road, street
呼ぶ|よぶ|1266440|to summon
今日|きょう|1579110|today
休む|やすむ|1227560|to rest
する|する|1157170|to do
弟|おとうと|1581930|younger brother
働く|はたらく|1451150|to work
お酒|おさけ|1329015|alcohol
今|いま|1288850|now
外|そと|1203250|outside
降る|ふる|1282790|to fall
洗う|あらう|1390930|to wash
写真|しゃしん|1321900|photograph, photo
好き|すき|1277450|liked, favourite
公園|こうえん|1273270|park
とても|とても|1008630|very
猫|ねこ|1467640|cat
さん|さん|1005340|Mr., Mrs., Miss, Ms.
いい|いい|2820690|good
それから|それから|1006980|and then, after that
いいえ|いいえ|1583250|no
はい|はい|1010080|yes
たくさん|たくさん|1415870|a lot
でも|でも|1008460|but, however
じゃあ|じゃあ|1005900|then, well
どうぞ|どうぞ|1189130|here you are
お兄さん|おにいさん|1001830|older brother
もしもし|もしもし|1012550|hello
ない|ない|1529520|nonexistent, not being
忘れる|わすれる|1519210|to leave carelessly
カメラ|カメラ|1038350|camera
出口|でぐち|1338850|exit
出る|でる|1338240|to leave, to exit
雨|あめ|1171900|rain
大人|おとな|1414170|adult
一人|ひとり|1576150|one person
近い|ちかい|1242130|near, close
白い|しろい|1474910|white
お母さん|おかあさん|1002650|mother, mum
買い物|かいもの|1589730|shopping
二つ|ふたつ|1461160|two
*もう一度|もういちど|2005860|once more, again
*日本語|にほんご|1464530|Japanese
*すみません|すみません|1295060|excuse me, I'm sorry
*ありがとうございます|ありがとうございます|1541040|thank you
*お願いします|おねがいします|1001720|please
`;

/** Added in brackets after the dictionary's meaning, where that alone would mislead. */
export const CLEARER_NOTES: Record<string, string> = { "お兄さん": "someone else's, or when you speak to your own" };

/** Allowed although the open N5 list has no row for them. Each needs its reason here. */
export const SET_PHRASES: Record<string, string> = {
  "すみません": "Set phrase. The open N5 list leaves out greetings and apologies. Assumed at 30% of N5.",
  "ありがとうございます": "Set phrase. The open N5 list leaves out greetings and thanks. Assumed at 30% of N5.",
  "こんにちは": "Greeting. Used only for the sound check.",
  "お願いします": "Spec section 9 requires 予約をお願いします in unseen dialogue B.",
  "日本語": "Name of the learner's own subject: 日本 plus 〜語, which is on the list.",
};
/** One dictionary word built only from pieces that are on the N5 list. */
export const COMPOUNDS: Record<string, string[]> = { "何時": ["何", "～時"], "もう一度": ["もう", "一", "～度"] };
/** Proper names used in the sentences. */
export const NAMES: Record<string, string> = { "リー": "リー", "まい": "まい", "佐藤": "さとう", "田中": "たなか", "中野": "なかの" };

/** Numerals and counters, all on the N5 list. A counted word such as 三十分 gets a note built from these. */
export const COUNTED_ROWS = String.raw`
七時|しちじ|seven o'clock
十一時|じゅういちじ|eleven o'clock
五時|ごじ|five o'clock
六時|ろくじ|six o'clock
十時|じゅうじ|ten o'clock
九時|くじ|nine o'clock
十二時|じゅうにじ|twelve o'clock
八時|はちじ|eight o'clock
三十分|さんじゅっぷん|thirty minutes
八千円|はっせんえん|8,000 yen
三千円|さんぜんえん|3,000 yen
二階|にかい|second floor
五階|ごかい|fifth floor
二冊|にさつ|two, counting books
三人|さんにん|three people
`;
export const NUMERALS: Record<string, number> = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9, "十": 10, "千": 1000 };
/** Counter -> JMdict sequence number and the gloss that names it. */
export const COUNTERS: Record<string, { seq: number; gloss: string }> = {
  "時": { seq: 2020680, gloss: "o'clock" }, "分": { seq: 1502840, gloss: "minute" }, "円": { seq: 1175570, gloss: "yen" },
  "階": { seq: 1203020, gloss: "floor" }, "冊": { seq: 1298520, gloss: "counter for books" }, "人": { seq: 2149890, gloss: "counter for people" },
};
