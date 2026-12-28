import { useEffect } from "preact/hooks";
import { Buddy } from "./Buddy.tsx";
import { feedback, HANAMARU } from "./feedback.ts";
import "../styles/visuals.css";

/** A flower mark and falling petals at the end of a session or a test. It marks that the work is done and says nothing about the result. */
export function Party() {
  useEffect(() => feedback.done(), []);
  return (
    <div class="party" aria-hidden="true">
      <Buddy who="Mai" mood="right" small /><div class="flower" dangerouslySetInnerHTML={{ __html: HANAMARU }} /><Buddy mood="right" small />
      {Array.from({ length: 16 }, (_, i) => <i key={i} style={{ "--x": `${(i * 37) % 100}%`, "--t": `${1900 + ((i * 7) % 5) * 260}ms`, "--w": `${300 + ((i * 11) % 9) * 110}ms` }} />)}
    </div>
  );
}
