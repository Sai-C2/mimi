/** What counts as a question. */
/** Sentences that end in か are questions in these dialogues, so they must end in a rise like 見る？ does. */
export const spokenText = (text: string): string => text.replace(/か。/g, "か？");
