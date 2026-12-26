/** Minimal pairs. contrast | kana A | written A | meaning A | accent | kana B | written B | meaning B | accent
 *  accent = mora after which pitch drops (0 = flat). Meanings must be JMdict glosses. */
export const PAIR_ROWS = String.raw`
voicing|てんき|天気|weather|1|でんき|電気|electricity|1
voicing|たいがく|退学|dropping out of school|0|だいがく|大学|university|0
voicing|きん|金|gold|1|ぎん|銀|silver|1
voicing|かん|缶|can|1|がん|癌|cancer|1
voicing|ふた|蓋|lid|0|ぶた|豚|pig|0
voicing|パス|パス|pass|1|バス|バス|bus|1
voicing|たく|炊く|to cook (grains, e.g. rice)|0|だく|抱く|to embrace|0
voicing|てんし|天使|angel|1|でんし|電子|electron|1
long|おばさん|おばさん|aunt|0|おばあさん|おばあさん|grandmother|2
long|ここ|此処|here|0|こうこう|高校|senior high school|0
long|ビル|ビル|multi-storey building|1|ビール|ビール|beer|1
long|かど|角|corner|1|カード|カード|card|1
long|とる|取る|to take|1|とおる|通る|to go past|1
long|ちず|地図|map|1|チーズ|チーズ|cheese|1
long|くろ|黒|black|1|くろう|苦労|hardship|1
long|ご|五|five|1|ごう|号|number|1
sokuon|きて|来る|to come|1|きって|切る|to cut|1
sokuon|かた|肩|shoulder|1|かった|勝つ|to win|1
sokuon|かこ|過去|the past|1|かっこ|括弧|parentheses|1
sokuon|せかい|世界|the world|1|せっかい|石灰|lime|1
sokuon|いた|居る|to be|0|いった|行く|to go|0
sokuon|きた|来る|to come|1|きった|切る|to cut|1
sokuon|まて|待つ|to wait|1|まって|待つ|to wait|1
sokuon|しゅちょう|主張|claim|0|しゅっちょう|出張|business trip|0
nasal|あに|兄|older brother|1|あんい|安易|easy|1
nasal|かじ|家事|housework|1|かんじ|幹事|organizer|1
nasal|しどう|指導|guidance|0|しんどう|振動|vibration|0
nasal|たにん|他人|stranger|0|たんにん|担任|homeroom teacher|0
nasal|きねん|記念|commemoration|0|きんえん|禁煙|quitting smoking|0
nasal|しかい|視界|field of vision|0|しんかい|深海|deep sea|0
nasal|かだい|課題|assignment|0|かんだい|寛大|tolerant|0
nasal|きこう|気候|climate|0|きんこう|近郊|outskirts|0
ra-na|はら|腹|belly|2|はな|花|flower|2
ra-na|つら|面|face, mug|2|つな|綱|rope|2
ra-na|ライス|ライス|rice|1|ナイス|ナイス|nice|1
ra-na|ライフ|ライフ|life|1|ナイフ|ナイフ|knife|1
ra-na|わら|藁|straw|1|わな|罠|trap|1
ra-na|ライト|ライト|light|1|ナイト|ナイト|night|1
ra-na|ラマ|ラマ|llama|1|なま|生|raw|1
ra-na|らん|欄|column|1|なん|難|difficulty|1
`;
/** Inflected forms used as pair words: kana -> how it is formed and what it means. */
export const PAIR_FORMS: Record<string, { form: "te" | "ta" | "imp"; written: string; meaning: string }> = {
  "きて": { form: "te", written: "来て", meaning: "come (て-form)" }, "きって": { form: "te", written: "切って", meaning: "cut (て-form)" },
  "かった": { form: "ta", written: "勝った", meaning: "won" }, "いた": { form: "ta", written: "いた", meaning: "was there" }, "いった": { form: "ta", written: "行った", meaning: "went" },
  "きた": { form: "ta", written: "来た", meaning: "came" }, "きった": { form: "ta", written: "切った", meaning: "cut (past)" },
  "まて": { form: "imp", written: "待て", meaning: "wait! (command)" }, "まって": { form: "te", written: "待って", meaning: "wait (て-form)" },
};
