import { useEffect, useState } from "react";
import { GREETING_LINES } from "../../core/greeting";

/** The app's mark: a page with its lines. Same drawing as the installed icon. */
export function Logo({ size = 96 }: { size?: number }) {
  return (
    <svg className="splash-logo" width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
      <rect width="96" height="96" rx="20" fill="#0e1013" />
      <rect x="24" y="18" width="48" height="60" rx="5" fill="#f7f5f0" />
      <rect x="31" y="28" width="24" height="5" rx="2.5" fill="#1d1d1b" />
      <rect x="31" y="40" width="34" height="3.5" rx="1.75" fill="#8a8a84" />
      <rect x="31" y="48" width="34" height="3.5" rx="1.75" fill="#8a8a84" />
      <rect x="31" y="56" width="22" height="3.5" rx="1.75" fill="#4cc2a9" />
    </svg>
  );
}

// The whole thing lasts about 3.6 s: in, the four lines, then everything folds
// into the logo, which bounces, and the screen goes away. A tap skips it.
const COLLAPSE_AT = 2900;
const END_AT = 3700;

/** Shown once, over the app, the first time it opens. */
export function Splash({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<"in" | "out">("in");
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const toOut = setTimeout(() => setPhase("out"), reduced ? 1800 : COLLAPSE_AT);
    const done = setTimeout(onDone, reduced ? 2200 : END_AT);
    return () => { clearTimeout(toOut); clearTimeout(done); };
  }, [onDone, reduced]);

  const skip = () => { setPhase("out"); setTimeout(onDone, reduced ? 0 : 700); };

  return (
    <div
      className={`splash ${phase === "out" ? "splash-out" : ""}`}
      role="dialog" aria-label="Bienvenida a CVFlow"
      onClick={skip}
      onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") skip(); }}
      tabIndex={0}
      // eslint-disable-next-line jsx-a11y/no-autofocus
      ref={(el) => el?.focus()}
    >
      <div className="splash-stack">
        <p className="splash-word" aria-label="CVFlow">
          {"CVFLOW".split("").map((ch, i) => <span key={i} style={{ animationDelay: `${0.35 + i * 0.05}s` }}>{ch}</span>)}
        </p>
        <Logo />
        <ul className="splash-lines">
          {GREETING_LINES.map((line, i) => <li key={line} style={{ animationDelay: `${0.9 + i * 0.4}s` }}>{line}</li>)}
        </ul>
      </div>
      <p className="splash-skip">Toca para empezar</p>
    </div>
  );
}
