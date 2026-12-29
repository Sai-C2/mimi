import { useState } from "preact/hooks";
import { isIOS } from "../../platform/env.ts";
import { Mark } from "../../ui/icons.tsx";
import { Button, Screen } from "../../ui/ui.tsx";
import { AddArt, HomeArt, ShareArt } from "./art.tsx";
import "../../styles/screens.css";

/** Browser tab only. There is deliberately no way into study from here. */
export function InstallScreen({ ios = isIOS() }: { ios?: boolean }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const address = location.origin + location.pathname;
  const copy = async () => { try { await navigator.clipboard.writeText(address); setCopied("yes"); } catch { setCopied("no"); } };
  return (
    <Screen>
      <div class="brand"><Mark size={30} /><span>Mimi</span></div>
      <div class="page-title">
        <h1 class="h1">{ios ? "Add Mimi to your Home Screen" : "Open Mimi on your iPhone"}</h1>
        <p class="muted measure">{ios ? "Mimi is a Japanese listening practice that runs from your Home Screen. On its first start it downloads all its sounds. When it says “Ready for offline use”, you can study without a connection." : "Mimi is a Japanese listening practice made for iPhone. Open this address in Safari there, then follow the steps."}</p>
      </div>
      {!ios && (
        <div class="stack g2">
          <p class="small" style={{ overflowWrap: "anywhere" }}><b>{address}</b></p>
          <div><Button variant="secondary" small icon="copy" onClick={copy}>{copied === "yes" ? "Address copied" : "Copy address"}</Button></div>
          <p class="small rust" role="status">{copied === "no" ? "Copying was blocked. Select the address above instead." : ""}</p>
        </div>
      )}
      <ol class="steps">
        <li><ShareArt /><div class="stack g1"><h2 class="h3">1. Tap Share</h2><p class="small muted">It is in the browser toolbar. If you can't see it, tap the ••• button first.</p></div></li>
        <li><AddArt /><div class="stack g1"><h2 class="h3">2. Add to Home Screen</h2><p class="small muted">Scroll down the list to find it. If you see “Open as Web App”, leave it on.</p></div></li>
        <li><HomeArt /><div class="stack g1"><h2 class="h3">3. Open Mimi from there</h2><p class="small muted">Study starts in the Home Screen app. You can close this tab.</p></div></li>
      </ol>
      <div class="note"><h2 class="h3">Why not study here?</h2><p class="small muted measure">iPhone keeps browser tabs and Home Screen apps in separate storage. Studying in both would split your progress in two, so Mimi only runs from the Home Screen.</p></div>
    </Screen>
  );
}
