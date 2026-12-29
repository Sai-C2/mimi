import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { audio } from "../../platform/audio.ts";
import type { Dialogue, Entry, Sentence, Token } from "../../types.ts";
import { Icon } from "../../ui/icons.tsx";
import { Avatar, WordPicture } from "../../ui/Picture.tsx";
import { Talk, verdict } from "../../ui/Buddy.tsx";
import { AiMark, Button, Choice, clock, IconButton, Ja, PlayButton, SayButton, Screen, Sheet, useAudio, useOnce, type JaView } from "../../ui/ui.tsx";
import { press, useIntoView, useKit, type Clip, type Take } from "./hooks.ts";
import type { Mark } from "../../lib/answer.ts";

/* ───────── Frame ───────── */
/** Focused practice: no tabs. Leaving always keeps what was done. */
export function Frame({ block, sub, left, over = "Last one", footer, center, children, class: c = "" }: { block: string; sub?: ComponentChildren; /** Milliseconds left in the block. */ left?: number | null; /** Shown once the time is used up. */ over?: string; footer?: ComponentChildren; center?: boolean; children: ComponentChildren; class?: string }) {
  const { app } = useKit();
  const s = left == null ? 0 : Math.max(0, Math.ceil(left / 1000));
  return (
    <Screen class={`session ${c}`} center={center} footer={footer}
      left={<IconButton icon="close" label="Leave the session. Your progress is saved." onClick={() => { audio.stop(); app.actions.go("today"); }} />}
      title={<div class="where"><p class="where-block">{block}</p>{sub && <p class="where-sub num">{sub}</p>}</div>}
      right={left == null ? null : left <= 0 ? <p class="time over">{over}</p> : <p class="time num"><span aria-hidden="true">{clock(left)}<small> left</small></span><span class="vh">{`${Math.floor(s / 60)} min ${s % 60} s left in this part`}</span></p>}>
      {children}
    </Screen>
  );
}
/** Bottom bar with playback kept under the thumb. */
export function Dock({ left, clip, right, playRef }: { left?: ComponentChildren; clip: Clip; right?: ComponentChildren; playRef?: RefObject<HTMLDivElement | null> }) {
  return (
    <div class={`dock ${left ? "three" : ""}`}>
      {left}
      <div class="dock-play" ref={playRef}><PlayButton size="md" state={clip.state} played={clip.heard > 0 || clip.starts > 0} onPress={press(clip)} /></div>
      {right}
    </div>
  );
}
/** Says why there is no sound. Nothing is graded because of it. */
export function AudioTrouble({ error }: { error?: string }) {
  return <p class="small trouble seen" role="alert" ref={useIntoView<HTMLParagraphElement>()}><b>The audio did not play.</b> {error ?? "Try again. If it keeps failing, close Mimi and open it again."}</p>;
}

/** Right or not, and why. The words carry it, the colour and the face only support. */
export function Verdict({ right, who, n = 0, children }: { right: boolean; /** Said by a character. Without one it is a plain note. */ who?: string; /** Changes the wording from item to item. */ n?: number; children?: ComponentChildren }) {
  const box = useIntoView<HTMLDivElement>();
  if (!who) return <div class={`note seen ${right ? "good" : "warn"} reveal`} ref={box}><p class="h3">{verdict(right, n, false)}</p>{children}</div>;
  return <div class="seen" ref={box}><Talk who={who} right={right} title={verdict(right, n, false)}>{children && <div class="small">{children}</div>}</Talk></div>;
}
/** Four meanings, marked by Mimi. "I don't know" counts as missed, so guessing is never needed. `picked` is set where the answer stays on this screen. */
export function Meanings({ options, picked, right, disabled, onPick }: { options: Entry[]; /** null for "I don't know". */ picked?: Entry | null; right?: boolean; disabled?: boolean; onPick(e: Entry | null): void }) {
  const done = picked !== undefined;
  return (
    <div class="meanings">
      <div class="choices" role="group" aria-label="What does it mean?">{options.map((o) => <Choice key={o.id} disabled={disabled || done} tone={!done ? undefined : o === picked ? (right ? "right" : "wrong") : "dim"} onPress={() => onPick(o)}>{o.meaning}</Choice>)}</div>
      {!done && <Button variant="quiet" small class="cant" aria-disabled={disabled} onClick={() => { if (!disabled) onPick(null); }}>I don't know</Button>}
    </div>
  );
}

/* ───────── Text ───────── */
const KANA = /[\u3040-\u30ff]/;
/** English notes with Japanese or Chinese inside. Each run gets its language, so fonts and VoiceOver are right. A run without kana is what the word before it says ("Japanese 丈夫", "Chinese 丈夫"), otherwise `han`. */
export function Mixed({ text, han = "ja" }: { text: string; han?: "ja" | "zh-Hans" }) {
  const parts = text.split(/([\u2e80-\u30ff\u3400-\u9fff\uf900-\ufaff\uff01-\uff9f＿]+(?:[ 、。]*[\u2e80-\u30ff\u3400-\u9fff\uf900-\ufaff\uff01-\uff9f＿]+)*)/);
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} lang={KANA.test(p) || /Japanese $/.test(parts[i - 1]) ? "ja" : /(Chinese|Mandarin|Cantonese|says) $/.test(parts[i - 1]) ? "zh-Hans" : han}>{p}</span> : p))}</>;
}
/** The learner's answer, one beat at a time, with the corrections in place. The sentence beside it says the same in words. */
export function Moras({ marks, typed }: { marks: Mark[]; typed: string }) {
  return (
    <p class="moras">
      <span class="vh">You typed <span lang="ja">{typed}</span></span>
      <span lang="ja" aria-hidden="true">
        {marks.map((m, i) => (
          <span key={i} class={`beat ${m.kind}`}>
            <span class={`mora ${m.kind}`}>{m.kind === "missing" ? (m.expected ?? m.mora) : m.mora}</span>
            {(m.kind === "wrong" || m.kind === "spelling") && m.expected && <span class="fix">{m.expected}</span>}
          </span>
        ))}
      </span>
    </p>
  );
}

/** A sentence whose words open a sheet. Real inline text, so lines break between phrases and punctuation never stands alone. */
function Words({ s, view, onWord }: { s: Sentence; view: JaView; onWord(t: Token): void }) {
  return (
    <span lang="ja" class={view === "ruby" ? "has-ruby" : ""}>
      {s.tokens.map((t, i) => t.word || t.note
        ? <span key={i} role="button" tabIndex={0} class={`word ${t.note ? "extra-word" : ""}`} onClick={() => onWord(t)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onWord(t); } }}><Ja segs={t.segs} view={view} /></span>
        : <Ja key={i} segs={t.segs} view={view} />)}
    </span>
  );
}

/* ───────── What a word means ───────── */
const POS_NOTE = (e: Entry) => [e.pos, e.origin === "loan" && e.loanFrom ? `from ${e.loanFrom}` : ""].filter(Boolean).join(" · ");
const RELATION = { same: "Same idea", partial: "Overlaps, not identical", "false-friend": "False friend" } as const;

/** English first, then the word, then how it is used, then the Chinese comparison. */
export function Meaning({ entry, headRef }: { entry: Entry; headRef?: RefObject<HTMLHeadingElement | null> }) {
  return (
    <>
      <div class="answer">
        <WordPicture id={entry.id} />
        <h1 class="gloss" tabIndex={-1} ref={headRef}>{entry.meaning}</h1>
        <p class="target"><Ja segs={entry.segs} view="ruby" /></p>
        <p class="small muted">{POS_NOTE(entry)}{entry.forms && <> · polite form <span lang="ja">{entry.forms.polite}</span></>}</p>
      </div>
      <Example s={entry.example} />
      {entry.chinese && <Chinese c={entry.chinese} />}
    </>
  );
}
export function Example({ s, view = "ruby" }: { s: Sentence; view?: JaView }) {
  return (
    <div class="example">
      <div class="row top"><p class="ja-m grow"><Ja segs={s.segs} view={view} /></p><SayButton id={s.audio} label="Play the example" /></div>
      <p class="muted">{s.en}</p>
      <AiMark origin={s.origin} />
    </div>
  );
}
/** A form without a reading gets no row: Chinese has no such word, or the reading is not certain. The note says it. */
function Chinese({ c }: { c: NonNullable<Entry["chinese"]> }) {
  return (
    <section class="chinese" aria-label="Compared with Chinese">
      <p class="chinese-head"><span class="cap">In Chinese</span><span class={`cap rel ${c.relation}`}>{RELATION[c.relation]}</span></p>
      {c.mandarin.length + c.cantonese.length > 0 && <div class="zh">
        {c.mandarin.length > 0 && <p><span lang="zh-Hans" class="han">{c.simp}</span><span class="rd" lang="zh-Latn-pinyin">{c.mandarin.join(", ")}</span><span class="cap faint">Mandarin</span></p>}
        {c.cantonese.length > 0 && <p><span lang="zh-Hant" class="han">{c.trad}</span><span class="rd" lang="yue-Latn-jyutping">{c.cantonese.join(", ")}</span><span class="cap faint">Cantonese</span></p>}
      </div>}
      {c.note && <p class="small"><Mixed text={c.note} han="zh-Hans" /></p>}
    </section>
  );
}
export function WrongButton({ target, label = "This looks wrong" }: { target: Parameters<ReturnType<typeof useKit>["report"]>[0]; label?: string }) {
  const { report } = useKit();
  return <Button variant="quiet" small icon="flag" class="wrong-btn" onClick={() => report(target)}>{label}</Button>;
}

/* ───────── Sheets ───────── */
export function ReportSheet({ label, cardId, onClose, onSend }: { label: string; cardId?: string; onClose(): void; onSend(note: string): Promise<void> }) {
  const note = useRef<HTMLTextAreaElement>(null), once = useOnce();
  return (
    <Sheet title="This looks wrong" onClose={onClose}>
      <p class="muted">{cardId ? "This card stops appearing until you have checked it in Settings." : "This is saved to your list in Settings, so it can be checked."}</p>
      <div class="stack g2">
        <label class="small" for="report-note">What looks wrong? Optional.</label>
        <textarea id="report-note" ref={note} class="field report-note" rows={3} placeholder="Reading, meaning, audio…" />
      </div>
      <Button onClick={() => void once(() => onSend(note.current?.value ?? ""))}>{cardId ? "Report and move on" : "Save the report"}</Button>
      <p class="vh">Reporting {label}</p>
    </Sheet>
  );
}
/** A word tapped in a transcript. */
export function WordSheet({ token, onClose }: { token: Token; onClose(): void }) {
  const { app } = useKit();
  const entry = token.word ? app.course.entries.find((e) => e.id === token.word) : undefined;
  if (entry) return (
    <Sheet title={<span class="vh">Word</span>} onClose={onClose}>
      <div class="word-sheet">
        <div class="answer">
          <WordPicture id={entry.id} />
          <p class="gloss">{entry.meaning}</p>
          <div class="row"><p class="target grow"><Ja segs={entry.segs} view="ruby" /></p><SayButton id={entry.audio.word[0]} label="Play the word" /></div>
          <p class="small muted">{POS_NOTE(entry)}</p>
        </div>
        <Example s={entry.example} />
        {entry.chinese && <Chinese c={entry.chinese} />}
      </div>
    </Sheet>
  );
  const n = token.note;
  if (!n) return null;
  return (
    <Sheet title={<span class="vh">Word</span>} onClose={onClose}>
      <div class="answer">
        <p class="gloss">{n.meaning}</p>
        <p class="target"><Ja segs={n.written === n.reading ? [{ t: n.written }] : token.segs.length === 1 && !token.segs[0].r ? [{ t: n.written }] : [{ t: n.written, r: n.reading }]} view="ruby" /></p>
        <p class="small muted">An N5 word outside your 100. You will not be asked for it.</p>
      </div>
    </Sheet>
  );
}

/* ───────── Dialogue text ───────── */
/** The whole dialogue, aligned by speaker. The line being heard is marked, and stays in view. */
export function Script({ d, view, english, current, onWord }: { d: Dialogue; view: JaView; english: boolean; current: number; onWord?(t: Token): void }) {
  const { snap } = useAudio();
  const list = useRef<HTMLOListElement>(null);
  const first = Object.keys(d.speakers)[0];
  useEffect(() => {
    if (current < 0) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.current?.children[current]?.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  }, [current]);
  return (
    <ol class="script" ref={list}>
      {d.lines.map((l, i) => {
        const on = current >= 0 ? current === i : snap.state === "playing" && (snap.id === l.audio || snap.id === l.slow);
        const who = d.speakers[l.speaker]?.name ?? l.speaker;
        return (
          <li key={i} class="turn" data-side={l.speaker === first ? "a" : "b"} data-on={on} aria-current={on ? "true" : undefined}>
            <Avatar who={who} />
            <div class="grow">
              <p class="who cap">{who}</p>
              <p class="ja-m">{onWord ? <Words s={l} view={view} onWord={onWord} /> : <Ja segs={l.segs} view={view} />}</p>
              {english && <p class="small muted">{l.en}</p>}
            </div>
            <SayButton id={l.audio} label={`Play line ${i + 1}, ${who}`} />
          </li>
        );
      })}
    </ol>
  );
}
/** A turn per line, raised for one speaker and lowered for the other. Shows how far the dialogue is, and nothing about what is said. */
export function Turns({ d, index }: { d: Dialogue; index: number }) {
  const first = Object.keys(d.speakers)[0];
  return <div class="turns" aria-hidden="true">{d.lines.map((l, i) => <i key={i} data-side={l.speaker === first ? "a" : "b"} data-on={i === index} data-past={index > i} />)}</div>;
}
export function Toggle({ on, onChange, icon, children }: { on: boolean; onChange(on: boolean): void; icon?: "loop" | "slow"; children: ComponentChildren }) {
  return <button type="button" class="chip" aria-pressed={on} onClick={() => onChange(!on)}>{icon && <Icon name={icon} class="i20" />}{children}</button>;
}

/* ───────── Recording ───────── */
export const MicTrouble = ({ take }: { take: Take }) => (take.blocked ? <MicBlocked take={take} /> : null);
function MicBlocked({ take }: { take: Take }) {
  return (
    <div class="note warn seen" role="alert" ref={useIntoView<HTMLDivElement>()}>
      <p class="small"><b>{take.state === "unsupported" ? "This phone cannot record here." : take.state === "denied" ? "The microphone is blocked." : "The recording did not start."}</b>{" "}
        {take.state === "unsupported" ? "Say it aloud without recording. Everything else works."
          : take.state === "denied" ? "You can go on without it. To record, close Mimi completely, open it again and choose Allow. If iPhone does not ask, look in Settings, Apps, Safari, Microphone."
          : "Another app may be using the microphone. Close it and try again."}</p>
      {take.state !== "unsupported" && <Button variant="quiet" small icon="mic" onClick={() => void take.start()}>Try the microphone again</Button>}
    </div>
  );
}
/** Round record control. Turns into a clear stop control with the running time. */
export function RecordButton({ take, label = "Record" }: { take: Take; label?: string }) {
  const { app } = useKit(), [first] = useState(!app.progress.settings.micAsked);
  const text = take.recording ? `Stop ${clock(take.seconds * 1000)}` : take.state === "asking" ? "Waiting for permission" : label;
  return (
    <div class="rec-wrap">
      <button type="button" class="rec" data-on={take.recording} aria-label={take.recording ? "Stop recording" : label} onClick={() => void (take.recording ? take.stop() : take.start())}>
        <Icon name={take.recording ? "stop" : "mic"} />
      </button>
      <span class="play-label num" aria-hidden="true">{text}</span>
      <span class="vh" role="status">{take.recording ? "Recording" : ""}</span>
      {first && <span class="cap faint rec-note">Stays on this phone. Deleted when you move on.</span>}
    </div>
  );
}
