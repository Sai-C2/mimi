/**
 * The 100 pilot words. One row per word, authored by hand.
 * id | lesson | word with ruby | origin | glosses (each must be a JMdict gloss of ONE sense) | say | example | English | situation
 * origin: w = native Japanese, k = Sino-Japanese, l = loanword
 * say: S = tagged `active`, gets a speaking card. "-" = no speaking card.
 */
export const WORD_ROWS = String.raw`
w001|1|{友達|ともだち}|w|friend|S|{友達|ともだち}と {映画|えいが}を {見|み}ます。|I'm watching a film with a friend.|Someone asks about your evening. Say you are watching a film with a friend.
w002|1|{海|うみ}|w|sea, ocean|S|{日曜日|にちようび}に {海|うみ}へ {行|い}きます。|I'm going to the sea on Sunday.|A colleague asks about Sunday. Say you are going to the sea.
w003|1|{泳|およ}ぐ|w|to swim|S|{海|うみ}で {泳|およ}ぎます。|I swim in the sea.|Say what you do at the sea: you swim there.
w004|1|{土曜日|どようび}|k|Saturday|-|{土曜日|どようび}に {友達|ともだち}と {出|で}かけます。|I'm going out with a friend on Saturday.|Making plans for the weekend.
w005|1|{出|で}かける|w|to go out|S|{何時|なんじ}に {出|で}かけますか。|What time are you going out?|Ask your friend what time they are going out.
w006|1|{家|いえ}|w|house, residence|S|{日曜日|にちようび}は {家|いえ}に います。|I'm at home on Sunday.|Someone suggests Sunday. Say you will be at home that day.
w007|1|{起|お}きる|w|to get up|S|{七時|しちじ}に {起|お}きます。|I get up at seven.|Say you get up at seven.
w008|1|{寝|ね}る|w|to sleep|S|{十一時|じゅういちじ}に {寝|ね}ます。|I go to sleep at eleven.|Say you go to sleep at eleven.
w009|1|レストラン|l|restaurant|-|レストランで {魚|さかな}を {食|た}べました。|I ate fish at a restaurant.|Talking about dinner last night.
w010|1|{魚|さかな}|w|fish|-|{魚|さかな}を {食|た}べますか。|Do you eat fish?|Choosing a dish with a friend.
w011|1|{映画|えいが}|k|movie, film|-|{家|いえ}で {映画|えいが}を {見|み}ました。|I watched a film at home.|Talking about last night.
w012|1|{日曜日|にちようび}|k|Sunday|-|{日曜日|にちようび}も {仕事|しごと}ですか。|Do you work on Sunday too?|Asking about someone's week.
w013|1|{見|み}る|w|to see, to look, to watch|S|テレビを {見|み}ますか。|Do you watch television?|Ask a friend whether they watch television.
w014|1|{食|た}べる|w|to eat|S|{何|なに}を {食|た}べますか。|What are you going to eat?|You are both looking at the menu. Ask your friend what they will eat.
w015|1|{行|い}く|w|to go|S|{駅|えき}へ {行|い}きます。|I'm going to the station.|A neighbour asks where you are going. Say you are going to the station.
w016|2|{近|ちか}く|w|near, neighbourhood|S|{家|いえ}の {近|ちか}くに {駅|えき}が あります。|There is a station near my house.|Describe where you live: there is a station near your house.
w017|2|{駅|えき}|k|railway station, train station|S|{駅|えき}は どこですか。|Where is the station?|Stop someone in the street and ask where the station is.
w018|2|ＡＴＭ|l|automated teller machine|S|{駅|えき}の {中|なか}に ＡＴＭが あります。|There is a cash machine inside the station.|Someone needs cash. Tell them there is a cash machine in the station.
w019|2|ある|w|to be, to exist|S|{近|ちか}くに デパートは ありますか。|Is there a department store nearby?|Ask whether there is a department store nearby.
w020|2|いる|w|to be (of animate objects), to exist|S|{家|いえ}に {猫|ねこ}が います。|I have a cat at home.|Tell someone you have a cat at home.
w021|2|{交番|こうばん}|k|police box|-|{駅|えき}の {前|まえ}に {交番|こうばん}が あります。|There is a police box in front of the station.|Giving directions to a lost visitor.
w022|2|お{巡|まわ}りさん|w|police officer|-|{交番|こうばん}に お{巡|まわ}りさんが います。|There is a police officer in the police box.|Telling someone who can help.
w023|2|{後|うし}ろ|w|back, behind|-|{銀行|ぎんこう}は デパートの {後|うし}ろに あります。|The bank is behind the department store.|Giving directions.
w024|2|{中|なか}|w|inside|-|かばんの {中|なか}に {本|ほん}が あります。|There is a book in the bag.|Saying where something is.
w025|2|デパート|l|department store|-|デパートで かばんを {買|か}いました。|I bought a bag at a department store.|Talking about where you bought something.
w026|2|{地図|ちず}|k|map|S|{地図|ちず}は どこに ありますか。|Where is the map?|You are at a tourist office. Ask where the map is.
w027|2|{分|わ}かる|w|to understand, to grasp|S|はい、{分|わ}かりました。|Yes, I understand.|Someone explains the way. Tell them you understand.
w028|2|トイレ|l|toilet|S|トイレは どこに ありますか。|Where is the toilet?|You are in a shop. Ask where the toilet is.
w029|3|{高|たか}い|w|expensive, high-priced|S|この かばんは {高|たか}いです。|This bag is expensive.|You look at a price tag. Say this bag is expensive.
w030|3|{安|やす}い|w|cheap, inexpensive|S|{駅|えき}の {前|まえ}に {安|やす}い {店|みせ}が あります。|There is a cheap shop in front of the station.|Recommend a shop: there is a cheap one in front of the station.
w031|3|{大|おお}きい|w|big, large|S|{大|おお}きい {魚|さかな}ですね。|That's a big fish.|React to the fish someone caught: it is a big one.
w032|3|{小|ちい}さい|w|small, little|S|{小|ちい}さい かばんを {買|か}いました。|I bought a small bag.|Say you bought a small bag.
w033|3|{軽|かる}い|w|light|-|この かばんは とても {軽|かる}いです。|This bag is very light.|Comparing bags in a shop.
w034|3|かばん|w|bag, briefcase|S|これは {私|わたし}の かばんです。|This is my bag.|Someone asks whose bag this one beside you is. Say it is yours.
w035|3|{黒|くろ}い|w|black|S|{黒|くろ}い かばんは ありますか。|Do you have a black bag?|Ask the shop assistant whether they have a black bag.
w036|3|{色|いろ}|w|colour|-|どんな {色|いろ}が {好|す}きですか。|What colour do you like?|Choosing something together.
w037|3|{丈夫|じょうぶ}|k|strong, durable|-|{丈夫|じょうぶ}な かばんですね。|That's a sturdy bag.|Commenting on how well something is made.
w038|3|きれい|k|pretty, lovely, beautiful|S|きれいな {海|うみ}ですね。|What a beautiful sea.|You arrive at the coast with a friend. Say the sea is beautiful.
w039|3|{少|すこ}し|w|small quantity, little|S|{少|すこ}し {高|たか}いですね。|It's a little expensive.|The price is higher than you hoped. Say so politely.
w040|3|{静|しず}か|w|quiet, silent|-|{静|しず}かな {店|みせ}ですね。|It's a quiet shop, isn't it?|Commenting on a small shop.
w041|3|{新|あたら}しい|w|new|-|{新|あたら}しい {映画|えいが}を {見|み}ました。|I saw a new film.|Talking about your weekend.
w042|4|{仕事|しごと}|w|work, job|S|{仕事|しごと}は {五時|ごじ}に {終|お}わります。|Work ends at five.|A friend wants to meet. Say work ends at five.
w043|4|{始|はじ}まる|w|to begin, to start|S|{映画|えいが}は {何時|なんじ}に {始|はじ}まりますか。|What time does the film start?|At the cinema, ask what time the film starts.
w044|4|{終|お}わる|w|to finish, to end|S|{仕事|しごと}は {何時|なんじ}に {終|お}わりますか。|What time does work finish?|Ask a colleague what time work finishes.
w045|4|{帰|かえ}る|w|to return, to go home|S|{六時|ろくじ}に {家|いえ}へ {帰|かえ}ります。|I go home at six.|Say you go home at six.
w046|4|{入|はい}る|w|to enter, to go into|-|この {店|みせ}に {入|はい}りますか。|Are you going into this shop?|Standing outside a shop with a friend.
w047|4|{走|はし}る|w|to run|S|{毎朝|まいあさ} {公園|こうえん}で {走|はし}ります。|I run in the park every morning.|Tell a colleague you run in the park every morning.
w048|4|{昼|ひる}ご{飯|はん}|w|lunch|-|{昼|ひる}ご{飯|はん}は {何|なに}を {食|た}べますか。|What are you having for lunch?|Chatting before the lunch break.
w049|4|{食堂|しょくどう}|k|cafeteria, dining hall|-|{食堂|しょくどう}で カレーを {食|た}べました。|I ate curry in the cafeteria.|Talking about lunch.
w050|4|{電車|でんしゃ}|k|train, electric train|S|{電車|でんしゃ}で {帰|かえ}ります。|I go home by train.|Someone offers you a lift. Say you are going home by train.
w051|4|{来|く}る|w|to come|S|{友達|ともだち}が {家|いえ}に {来|き}ます。|A friend is coming to my house.|Explain why you are busy: a friend is coming to your house.
w052|4|{毎朝|まいあさ}|w|every morning|-|{毎朝|まいあさ} コーヒーを {飲|の}みます。|I drink coffee every morning.|Talking about your routine.
w053|4|{大変|たいへん}|k|difficult, hard|-|{仕事|しごと}は {大変|たいへん}ですか。|Is work hard?|Asking a friend about a new job.
w054|4|カレー|l|curry|-|{昼|ひる}ご{飯|はん}は カレーです。|Lunch is curry.|Looking at the cafeteria menu.
w055|4|{買|か}う|w|to buy|S|{駅|えき}で {切符|きっぷ}を {買|か}います。|I'm buying a ticket at the station.|Say you are buying a ticket at the station.
w056|4|{飲|の}む|w|to drink|S|{水|みず}を {飲|の}みますか。|Would you like some water?|Your friend looks hot. Ask whether they will drink some water.
w057|4|コーヒー|l|coffee|S|コーヒーを {二|ふた}つ ください。|Two coffees, please.|Order two coffees.
w058|4|{勉強|べんきょう}|k|study|S|{毎日|まいにち} {日本語|にほんご}を {勉強|べんきょう}します。|I study Japanese every day.|Someone asks about your Japanese. Say you study every day.
w059|4|{新聞|しんぶん}|k|newspaper|-|{毎朝|まいあさ} {新聞|しんぶん}を {読|よ}みます。|I read the newspaper every morning.|Talking about your routine.
w060|5|{予約|よやく}|k|reservation, booking|S|ホテルを {予約|よやく}しました。|I booked a hotel.|Tell the hotel you made a reservation.
w061|5|{荷物|にもつ}|w|luggage, baggage|S|{荷物|にもつ}は ここに {置|お}いて ください。|Please put your luggage here.|A guest arrives with bags. Ask them to put the luggage here.
w062|5|{待|ま}つ|w|to wait|S|ちょっと {待|ま}って ください。|Please wait a moment.|You need a moment. Ask someone to wait.
w063|5|{書|か}く|w|to write|S|ここに {名前|なまえ}を {書|か}いて ください。|Please write your name here.|Hand over a form and ask for a name to be written here.
w064|5|{名前|なまえ}|w|name|S|{友達|ともだち}の {名前|なまえ}は {田中|たなか}です。|My friend's name is Tanaka.|Say that your friend's name is Tanaka.
w065|5|{部屋|へや}|w|room|S|{部屋|へや}は {二階|にかい}です。|The room is on the second floor.|Say the room is on the second floor.
w066|5|{置|お}く|w|to put, to place|S|かばんを そこに {置|お}いて ください。|Please put the bag there.|Ask someone to put the bag there.
w067|5|{曲|ま}がる|w|to turn|S|{駅|えき}の {前|まえ}で {右|みぎ}に {曲|ま}がって ください。|Please turn right in front of the station.|Direct the taxi driver: turn right in front of the station.
w068|5|まっすぐ|w|straight|S|この {道|みち}を まっすぐ {行|い}って ください。|Please go straight along this road.|Direct the taxi driver: go straight along this road.
w069|5|{右|みぎ}|w|right|-|{右|みぎ}を {見|み}て ください。|Please look to the right.|Following directions.
w070|5|{左|ひだり}|w|left|-|トイレは {左|ひだり}に あります。|The toilet is on the left.|Giving directions indoors.
w071|5|{鍵|かぎ}|w|key|S|{部屋|へや}の {鍵|かぎ}は どこですか。|Where is the room key?|You can't get into your room. Ask where the key is.
w072|5|{言|い}う|w|to say|S|もう {一度|いちど} {言|い}って ください。|Please say that once more.|You didn't catch it. Ask the person to say it once more.
w073|5|{重|おも}い|w|heavy|S|この {荷物|にもつ}は とても {重|おも}いです。|This luggage is very heavy.|Warn the porter that this luggage is very heavy.
w074|5|{番号|ばんごう}|k|number|-|{部屋|へや}の {番号|ばんごう}を {書|か}いて ください。|Please write the room number.|Filling in a form.
w075|5|{電話|でんわ}|k|telephone call, phone call|S|ホテルに {電話|でんわ}して ください。|Please call the hotel.|Ask someone to phone the hotel.
w076|5|エレベーター|l|elevator, lift|S|エレベーターは どこに ありますか。|Where is the lift?|Your bags are heavy. Ask where the lift is.
w077|5|タクシー|l|taxi|S|タクシーを {呼|よ}んで ください。|Please call a taxi.|Ask the front desk to call a taxi.
w078|5|{手紙|てがみ}|w|letter|-|{友達|ともだち}に {手紙|てがみ}を {書|か}きました。|I wrote a letter to a friend.|Talking about keeping in touch.
w079|6|アニメ|l|animation, anime|S|{昨日|きのう}、アニメを {見|み}た。|I watched an anime yesterday.|Tell a close friend you watched an anime yesterday.
w080|6|{面白|おもしろ}い|w|interesting, fascinating|S|この アニメ、{面白|おもしろ}い？|Is this anime interesting?|Ask a close friend whether this anime is interesting.
w081|6|{本当|ほんとう}|k|truth, reality|S|それは {本当|ほんとう}？|Is that true?|A close friend tells you surprising news. Ask whether it is true.
w082|6|{忙|いそが}しい|w|busy|S|{今日|きょう}は {忙|いそが}しい？|Are you busy today?|Ask a close friend whether they are busy today.
w083|6|{今晩|こんばん}|k|tonight, this evening|-|{今晩|こんばん}、{何|なに}を {食|た}べる？|What are you eating tonight?|Asking a close friend about dinner.
w084|6|{一緒|いっしょ}|k|together|S|{一緒|いっしょ}に {帰|かえ}る？|Shall we go home together?|You and a close friend are both leaving. Suggest going home together.
w085|6|{難|むずか}しい|w|difficult, hard|S|{日本語|にほんご}は {難|むずか}しい？|Is Japanese difficult?|Ask a close friend whether Japanese is difficult.
w086|6|{言葉|ことば}|w|word, phrase, expression|-|この {言葉|ことば}、{分|わ}かる？|Do you know this word?|Reading something together.
w087|6|{大丈夫|だいじょうぶ}|k|all right, OK|S|{大丈夫|だいじょうぶ}？ {少|すこ}し {休|やす}む？|Are you all right? Do you want to rest a bit?|A close friend looks tired. Ask if they are all right and want a short rest.
w088|6|{子供|こども}|w|child|-|{子供|こども}の {本|ほん}を {買|か}った。|I bought a children's book.|Talking about shopping.
w089|6|{昨日|きのう}|w|yesterday|S|{昨日|きのう}は {何|なに}を した？|What did you do yesterday?|Ask a close friend what they did yesterday.
w090|7|ゲーム|l|game|S|{弟|おとうと}は ゲームを して いる。|My younger brother is playing a game.|Your friend asks about your younger brother. Say he is playing a game.
w091|7|{兄|あに}|w|older brother, elder brother|-|{兄|あに}は {銀行|ぎんこう}で {働|はたら}いて いる。|My older brother works at a bank.|Talking about family.
w092|7|{強|つよ}い|w|strong|S|{兄|あに}は ゲームが とても {強|つよ}い。|My older brother is very good at games.|Warn a close friend that your older brother is very strong at games.
w093|7|{弱|よわ}い|w|weak|-|{私|わたし}は お{酒|さけ}に {弱|よわ}い。|I can't hold my drink.|Turning down another drink.
w094|7|{毎日|まいにち}|k|every day|-|{毎日|まいにち} ゲームを して いる。|I play games every day.|Talking about habits.
w095|7|{練習|れんしゅう}|k|practice, training|S|{今|いま}、{日本語|にほんご}を {練習|れんしゅう}して いる。|I'm practising Japanese right now.|A close friend calls. Say you are practising Japanese right now.
w096|7|{車|くるま}|w|car, automobile|-|{兄|あに}は {車|くるま}を {洗|あら}って いる。|My older brother is washing the car.|Saying what someone is doing.
w097|7|{雪|ゆき}|w|snow|S|{外|そと}は {雪|ゆき}が {降|ふ}って いる。|It's snowing outside.|Look out of the window and tell a close friend it is snowing.
w098|7|{山|やま}|w|mountain, hill|-|{山|やま}の {写真|しゃしん}を {見|み}て いる。|I'm looking at photos of mountains.|Saying what you are doing.
w099|7|{結婚|けっこん}|k|marriage|S|{兄|あに}は {結婚|けっこん}して いる。|My older brother is married.|A close friend asks about your older brother. Say he is married.
w100|7|{奥|おく}さん|w|wife|-|{奥|おく}さんは {今|いま}、{何|なに}を して いる？|What is your wife doing now?|Asking a close friend about his wife.
`;

/** Words with a `say` model shorter than the example sentence. */
export const SAY_MODEL: Record<string, { ja: string; en: string }> = { w060: { ja: "{予約|よやく}しました。", en: "I made a reservation." } };

/** Spec section 5 asks for the open N5 list. These five are not on it; the spec itself requires them. */
export const SPEC_EXCEPTIONS: Record<string, string> = {
  "予約": "Spec section 9 uses 予約 as the worked example card.",
  "ＡＴＭ": "Spec section 5, dialogue 2 is set around finding a cash machine.",
  "アニメ": "Spec section 5, dialogue 6 is a conversation about an anime.",
  "ゲーム": "Spec section 5, dialogue 7 is set around playing a game.",
  "お願い": "Spec section 9 requires 予約をお願いします in unseen dialogue B.",
};

type Zh = { simp: string; trad: string; /** The reading that fits this word, where the character has several. */ mandarin?: string; /** Where the usual reading is not the first one in Unihan. */ cantonese?: string; relation: "same" | "partial" | "false-friend"; note: string };
/** Added in brackets after the dictionary's meaning, where that alone would mislead. */
export const CLEARER: Record<string, string> = {
  w018: "cash machine", w019: "things, not people or animals", w033: "not heavy", w091: "my own", w100: "someone else's",
};
/** Chinese comparison, only where it helps. Other readings are filled from CC-CEDICT and Unihan at build time. */
export const CHINESE: Record<string, Zh> = {
  w002: { simp: "海", trad: "海", relation: "same", note: "Same idea. In daily speech Chinese often says 海边 for the seaside; Japanese says just 海." },
  w006: { simp: "家", trad: "家", relation: "partial", note: "家 (いえ) is the building or your home. Chinese 家 also means family. Japanese usually says 家族 for family." },
  w008: { simp: "寝", trad: "寢", relation: "partial", note: "Chinese keeps 寝 in words such as 寝室. For sleeping, Mandarin says 睡觉, Cantonese 瞓覺. In Japanese, 寝る is the everyday verb." },
  w010: { simp: "鱼", trad: "魚", relation: "same", note: "Same meaning." },
  w013: { simp: "见", trad: "見", mandarin: "jiàn", relation: "partial", note: "見る covers 看 for watching and looking. Reading a book is 読む. To meet a person, use 会う." },
  w014: { simp: "食", trad: "食", mandarin: "shí", relation: "same", note: "Cantonese still says 食 for eating. Mandarin says 吃." },
  w015: { simp: "行", trad: "行", mandarin: "xíng", cantonese: "haang4", relation: "partial", note: "行く is to go, like Mandarin 去. In Cantonese 行 means to walk." },
  w017: { simp: "驿", trad: "驛", relation: "partial", note: "駅 is the Japanese form of 驿, an old post station. Chinese today says 车站." },
  w021: { simp: "交番", trad: "交番", relation: "partial", note: "Not a word in modern Chinese. It is a small neighbourhood police post, close to 派出所." },
  w026: { simp: "地图", trad: "地圖", relation: "same", note: "Same word. Listen for ず: the Japanese ending is voiced." },
  w029: { simp: "高", trad: "高", relation: "partial", note: "高い is both high and expensive. For price Chinese says 贵. For a person's height Japanese says 背が高い." },
  w030: { simp: "安", trad: "安", relation: "false-friend", note: "In Chinese 安 is peaceful or safe. In Japanese 安い is cheap, like 便宜." },
  w033: { simp: "轻", trad: "輕", cantonese: "heng1", relation: "same", note: "Same idea for weight." },
  w036: { simp: "色", trad: "色", mandarin: "sè", relation: "same", note: "Same idea. Chinese usually says 颜色; Japanese 顔色 means the colour of someone's face." },
  w037: { simp: "丈夫", trad: "丈夫", relation: "false-friend", note: "Chinese 丈夫 is a husband. Japanese 丈夫 describes something sturdy or a person in good health." },
  w042: { simp: "仕事", trad: "仕事", relation: "partial", note: "Not a word in modern Chinese, which says 工作. Japanese 工作 means handicraft or construction work." },
  w047: { simp: "走", trad: "走", relation: "false-friend", note: "Mandarin 走 is to walk or leave. Japanese 走る is to run, like 跑. Cantonese 走 keeps some of the old sense of running off. It conjugates 走ります, not 走ます." },
  w049: { simp: "食堂", trad: "食堂", relation: "same", note: "Same idea: a canteen. In Japanese it can also be a small, simple restaurant." },
  w050: { simp: "电车", trad: "電車", relation: "partial", note: "Japanese 電車 is an ordinary commuter train. Chinese 电车 is usually a tram or trolleybus." },
  w053: { simp: "大变", trad: "大變", relation: "false-friend", note: "Chinese 大变 is a big change. Japanese 大変 is hard going, or an exclamation of trouble." },
  w056: { simp: "饮", trad: "飲", mandarin: "yǐn", relation: "same", note: "Cantonese still says 飲. Mandarin says 喝. Japanese also uses 飲む for taking medicine." },
  w058: { simp: "勉强", trad: "勉強", relation: "false-friend", note: "Chinese 勉强 is reluctant or to force someone. Japanese 勉強 is study, like 学习. Cantonese reads 勉強 as min5 koeng5." },
  w059: { simp: "新闻", trad: "新聞", relation: "false-friend", note: "Chinese 新闻 is news. Japanese 新聞 is the newspaper itself, like 报纸. News is ニュース." },
  w060: { simp: "预约", trad: "預約", relation: "same", note: "Same idea. Japanese also uses it for hotels and restaurants, where Chinese often says 预订." },
  w065: { simp: "部", trad: "部", relation: "partial", note: "部屋 is not a Chinese word; Chinese says 房间. The reading へや belongs to the whole word, not to 部." },
  w071: { simp: "键", trad: "鍵", relation: "partial", note: "Japanese 鍵 is a door key. In modern Chinese 键 is mostly a button or keyboard key; a door key is 钥匙." },
  w073: { simp: "重", trad: "重", mandarin: "zhòng", relation: "partial", note: "Heavy, as in zhòng. The chóng reading, to repeat, is a different idea." },
  w074: { simp: "番号", trad: "番號", relation: "partial", note: "Chinese 番号 is mainly a military unit's designation. Japanese 番号 is any number, like 号码." },
  w075: { simp: "电话", trad: "電話", cantonese: "din6 waa2", relation: "same", note: "Same word. Add する to make the verb: 電話する." },
  w078: { simp: "手纸", trad: "手紙", relation: "false-friend", note: "Chinese 手纸 is toilet paper. Japanese 手紙 is a letter you write to someone." },
  w081: { simp: "本当", trad: "本當", relation: "partial", note: "Not a word in everyday Chinese. Japanese 本当 is truth, like 真的. Do not read it as 本应 (ought to)." },
  w083: { simp: "今晚", trad: "今晚", relation: "same", note: "Same word. The last character is written 晩 in Japanese." },
  w087: { simp: "大丈夫", trad: "大丈夫", relation: "false-friend", note: "Chinese 大丈夫 is a man of courage. Japanese 大丈夫 is all right, like 没关系. It can also politely turn down an offer." },
  w095: { simp: "练习", trad: "練習", relation: "same", note: "Same word. Add する to make the verb: 練習する." },
  w096: { simp: "车", trad: "車", mandarin: "chē", relation: "same", note: "On its own, 車 is a car. A bicycle is 自転車 and a train is 電車." },
  w097: { simp: "雪", trad: "雪", relation: "same", note: "Same meaning. Snow falls with 降る: 雪が降る." },
  w098: { simp: "山", trad: "山", relation: "same", note: "Same meaning." },
  w099: { simp: "结婚", trad: "結婚", relation: "same", note: "Same word, different grammar. 結婚している means already married, not in the middle of a wedding." },
};

/** Unihan gives one Cantonese reading per character. Where that is not the reading used in this word, or Chinese has no such word, show none. */
export const NO_CANTONESE: Record<string, string> = {
  w058: "Unihan gives only koeng4 for 強. That is not the reading used in 勉強, so none is shown.",
  w021: "交番 is not a word in modern Chinese. A reading put together from Unihan would be made up, so none is shown.",
  w042: "仕事 is not a word in modern Chinese. A reading put together from Unihan would be made up, so none is shown.",
  w081: "本当 is not a word in everyday Chinese. A reading put together from Unihan would be made up, so none is shown.",
};

/** Second everyday readings of the same kanji that JMdict keeps under another number. Typed answers accept them. */
export const ALSO_READ: Record<string, { reading: string; seq: number }> = { w006: { reading: "うち", seq: 1191740 } };
