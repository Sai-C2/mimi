import type { Dialogue } from "../types.ts";

/** Text for the optional "Talk to Claude" button. Copied by hand into another app, so no key or network is involved. */
export function roleplayPrompt(dialogue: Dialogue): string {
  const casual = /casual/i.test(dialogue.register) && !/polite/i.test(dialogue.register);
  const both = /casual/i.test(dialogue.register) && /polite/i.test(dialogue.register);
  const style = both ? "Start in polite Japanese (です and ます), then switch to casual plain forms when it fits the scene." : casual ? "Use casual Japanese in plain forms, the way friends talk." : "Use polite Japanese, with です and ます.";
  return [
    "Let's do a short spoken roleplay in Japanese. I am a beginner, about a third of the way through JLPT N5. I read Chinese, so kanji can hide what I cannot hear.",
    `Scene: ${dialogue.setting}`,
    ...(dialogue.grammar ? [`Practise this grammar: ${dialogue.grammar.title}.`] : []),
    style,
    "Rules:",
    "1. Take one role and give me the other. You speak first.",
    "2. Keep every turn to one short sentence with N5 words. Write it in kana, with spaces between phrases.",
    "3. Wait for my answer each time. If I make a mistake, do not give me the answer. Say that something is off and let me try again first.",
    "4. Stop after about eight turns.",
    "5. At the end, give me at most two corrections in English, the ones that matter most.",
  ].join("\n");
}
