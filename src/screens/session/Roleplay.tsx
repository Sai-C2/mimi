import { useState } from "preact/hooks";
import { roleplayPrompt } from "../../lib/roleplay.ts";
import type { Dialogue } from "../../types.ts";
import { Button } from "../../ui/ui.tsx";

/** Optional practice outside the session. Shown on the summary and on Today once the session is closed, when no clock runs. */
export function Roleplay({ dialogue: d, announce }: { dialogue: Dialogue; announce?(text: string): void }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const copy = async () => {
    try { await navigator.clipboard.writeText(roleplayPrompt(d)); setCopied("yes"); announce?.("Prompt copied."); } catch { setCopied("no"); }
  };
  return (
    <section class="after-hours stack g2" aria-labelledby="talk">
      <h2 class="h3" id="talk">Talk to Claude</h2>
      <p class="small muted">Optional, needs the internet, and outside your 30 minutes. Copy a short roleplay for this dialogue and paste it into Claude.</p>
      <div><Button variant="secondary" small icon={copied === "yes" ? "check" : "copy"} onClick={() => void copy()}>{copied === "yes" ? "Copied" : "Copy the roleplay prompt"}</Button></div>
      {copied === "no" && <div role="alert" class="stack g2"><p class="small rust">Copying was refused. Select the text below instead.</p><textarea class="field prompt-text" readOnly rows={5} value={roleplayPrompt(d)} onFocus={(e) => e.currentTarget.select()} aria-label="Roleplay prompt" /></div>}
    </section>
  );
}
