import type { ComponentChildren } from "preact";

/** Large title that ends in the two sound arcs of the Mimi mark. */
export function Hero({ over, title, under, arcs = true }: { over?: ComponentChildren; title: string; under?: ComponentChildren; arcs?: boolean }) {
  return (
    <div class="hero">
      {over && <p class="small muted">{over}</p>}
      <h1 class="hero-line"><span>{title}</span>{arcs && <svg viewBox="12 3 28 42" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="5"><path d="M17 15a12.5 12.5 0 0 1 0 18" /><path d="M27 8.5a21.5 21.5 0 0 1 0 31" /></svg>}</h1>
      {under && <div class="muted">{under}</div>}
    </div>
  );
}
