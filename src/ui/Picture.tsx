import { knows, PersonShape } from "./Person.tsx";
import { pictureFile, WORD_PICTURES } from "./pictures.ts";
import "../styles/visuals.css";

/** Decoration. The words beside it say the same, so VoiceOver skips it, and a file that is missing leaves no hole. */
export function Picture({ name, class: c = "", size = 32 }: { name: string; class?: string; size?: number }) {
  return <img class={`pic ${c}`} src={pictureFile(name)} width={size} height={size} alt="" aria-hidden="true" draggable={false} onError={(e) => { e.currentTarget.style.display = "none"; }} />;
}
/** Only ever shown together with the meaning, because it gives the meaning away. */
export const WordPicture = ({ id }: { id: string }) => (WORD_PICTURES[id] ? <Picture name={WORD_PICTURES[id]} class="word-pic" size={84} /> : null);
export const Avatar = ({ who }: { who: string }) => (knows(who) ? <span class="avatar" aria-hidden="true"><svg viewBox="4 -2 56 56"><PersonShape who={who} /></svg></span> : null);
