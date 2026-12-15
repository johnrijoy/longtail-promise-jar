"use client";
// "Show the API" toggle: lists the CoinGecko endpoint behind the numbers next to it.
// The key is never shown or sent to the browser; only the path is.
import { useState } from "react";
import type { SourceView } from "@/lib/api-types";

export type { SourceView };

export function ShowApi({ sources, title = "Show the API" }: { sources: SourceView[]; title?: string }) {
  const [open, setOpen] = useState(false);
  const uniq = [...new Map(sources.map((s) => [s.endpoint, s])).values()];
  if (!uniq.length) return null;
  return (
    <div className="show-api">
      <button onClick={() => setOpen(!open)}>{open ? "Hide the API" : title}</button>
      {open && (
        <ul>
          {uniq.map((s) => (
            <li key={s.endpoint}>
              <code>GET {s.endpoint}</code>{" "}
              {s.sample ? "(sample file, made up)" : s.cached ? `(cached, ${s.fetchedAt})` : `(live, ${s.fetchedAt})`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
