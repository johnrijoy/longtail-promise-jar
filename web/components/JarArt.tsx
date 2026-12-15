// The jar, drawn: coins inside while the promise runs; it tips toward the friend when the promise breaks
// and pours out to them when it settles broken; the coins float back to you when it's kept.
export type ArtState = "Empty" | "Open" | "Active" | "Broken" | "Disputed" | "Paid" | "Refunded";

export function JarArt({ state, small = false }: { state: ArtState; small?: boolean }) {
  const coins = state === "Empty" || state === "Paid" || state === "Refunded" ? 0 : state === "Open" ? 3 : 6;
  const lid = state !== "Empty" && state !== "Open";
  return (
    <svg
      className={`jar-svg jar-${state}${small ? " small" : ""}`}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Jar: ${state}`}
    >
      <g className="jar-body">
        {lid && <rect className="lid" x="34" y="14" width="52" height="10" rx="3" />}
        <path className="glass" d="M38 26 h44 v6 q12 6 12 22 v44 q0 12 -12 12 h-44 q-12 0 -12 -12 v-44 q0 -16 12 -22z" />
        {Array.from({ length: coins }, (_, i) => (
          <ellipse
            key={i}
            className="coin"
            cx={44 + (i % 3) * 16}
            cy={98 - Math.floor(i / 3) * 9}
            rx="9"
            ry="4"
            style={{ animationDelay: `${i * 60}ms` }}
          />
        ))}
        {state === "Disputed" && (
          <text x="60" y="72" textAnchor="middle" className="mark">
            ?
          </text>
        )}
      </g>
      {state === "Paid" &&
        [0, 1, 2].map((i) => <ellipse key={i} className="coin pour" cx="14" cy="100" rx="7" ry="3" style={{ animationDelay: `${i * 180}ms` }} />)}
      {state === "Refunded" &&
        [0, 1, 2].map((i) => <ellipse key={i} className="coin back" cx="60" cy="40" rx="7" ry="3" style={{ animationDelay: `${i * 180}ms` }} />)}
    </svg>
  );
}
