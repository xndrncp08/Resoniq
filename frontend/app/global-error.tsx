"use client";

import { useEffect } from "react";
import { colors } from "@/lib/design-tokens";
import { reportClientError } from "@/components/app/ErrorReporter";

/**
 * Last-resort boundary for errors in the root layout itself. It replaces
 * the whole document, so global CSS and fonts aren't available: styles are
 * inline and use the brand's raw values.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportClientError("boundary", error, error.digest), [error]);
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: "80px 24px", background: colors.bg, color: colors.ink, fontFamily: "system-ui, sans-serif" }}>
        <title>Something went wrong, Resoniq</title>
        <h1 style={{ margin: "0 0 8px", fontSize: 28 }}>Something went wrong</h1>
        <p style={{ margin: 0, color: colors.muted }}>
          Resoniq hit an error loading this page.
          {error.digest && <span style={{ display: "block", marginTop: 8, fontSize: 13 }}>Reference: {error.digest}</span>}
        </p>
        <button type="button" onClick={() => retry()} style={{ marginTop: 24, height: 40, padding: "0 16px", border: 0, borderRadius: 6, background: colors.ink, color: colors.bg, font: "inherit", fontWeight: 600, cursor: "pointer" }}>
          Try again
        </button>
      </body>
    </html>
  );
}
