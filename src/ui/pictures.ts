/** One picture for each word, shown only together with its meaning. Files are in public/p/, made by tools/pictures/build.ts. */
export const WORD_PICTURES: Record<string, string> = {
  w001: "people-hugging", w002: "water-wave", w003: "person-swimming", w004: "own-saturday", w005: "backpack", w006: "house", w007: "alarm-clock", w008: "person-in-bed", w009: "fork-and-knife-with-plate", w010: "fish",
  w011: "clapper-board", w012: "own-sunday", w013: "eyes", w014: "face-savoring-food", w015: "person-walking", w016: "round-pushpin", w017: "station", w018: "atm-sign", w019: "package", w020: "cat",
  w021: "police-car-light", w022: "police-officer", w023: "own-behind", w024: "own-inside", w025: "department-store", w026: "world-map", w027: "light-bulb", w028: "toilet", w029: "money-with-wings", w030: "coin",
  w031: "elephant", w032: "ant", w033: "feather", w034: "handbag", w035: "black-circle", w036: "artist-palette", w037: "shield", w038: "cherry-blossom", w039: "pinching-hand", w040: "shushing-face",
  w041: "sparkles", w042: "office-worker", w043: "play-button", w044: "chequered-flag", w045: "house-with-garden", w046: "door", w047: "person-running", w048: "bento-box", w049: "pot-of-food", w050: "train",
  w051: "waving-hand", w052: "sunrise", w053: "anxious-face-with-sweat", w054: "curry-rice", w055: "shopping-cart", w056: "cup-with-straw", w057: "hot-beverage", w058: "open-book", w059: "newspaper", w060: "calendar",
  w061: "luggage", w062: "hourglass-not-done", w063: "writing-hand", w064: "identification-card", w065: "couch-and-lamp", w066: "palm-down-hand", w067: "right-arrow-curving-up", w068: "up-arrow", w069: "right-arrow", w070: "left-arrow",
  w071: "key", w072: "speaking-head", w073: "person-lifting-weights", w074: "input-numbers", w075: "telephone-receiver", w076: "elevator", w077: "taxi", w078: "envelope", w079: "television", w080: "grinning-squinting-face",
  w081: "hundred-points", w082: "person-juggling", w083: "night-with-stars", w084: "busts-in-silhouette", w085: "thinking-face", w086: "speech-balloon", w087: "ok-hand", w088: "child", w089: "own-yesterday", w090: "video-game",
  w091: "man", w092: "flexed-biceps", w093: "wilted-flower", w094: "own-every-day", w095: "bullseye", w096: "automobile", w097: "cloud-with-snow", w098: "mountain", w099: "ring", w100: "woman",
};
/** Pictures for the screens themselves. */
export const EXTRA_PICTURES = ["briefcase", "ear", "headphone", "keyboard", "memo", "person-walking-facing-right", "laptop", "potted-plant", "shopping-bags", "bellhop-bell", "popcorn", "convenience-store", "deciduous-tree", "evergreen-tree", "mobile-phone", "teacup-without-handle", "bar-chart"];
export const pictureFile = (name: string): string => `p/${name}.svg`;
