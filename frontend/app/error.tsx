"use client";

import { useEffect } from "react";
import { Button, LinkButton } from "@/components/app/ui";
import Feedback from "@/components/ui/Feedback";
import { reportClientError } from "@/components/app/ErrorReporter";

/**
 * Error boundary for every route under the root layout. Server errors
 * arrive with a generic message and a digest that matches the server log,
 * so nothing internal is shown here.
 */
export default function RouteError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    reportClientError("boundary", error, error.digest);
  }, [error]);

  return (
    <main id="main" className="frame py-20 font-body">
      <h1 className="font-display text-display-sm font-semibold">Something went wrong</h1>
      <Feedback tone="notice" className="mt-2">
        This page hit an error. Trying again usually fixes it.
        {error.digest && <span className="mt-2 block text-[13px]">Reference: {error.digest}</span>}
      </Feedback>
      <div className="mt-6 flex gap-2">
        <Button variant="primary" onClick={() => retry()}>Try again</Button>
        <LinkButton href="/">Home</LinkButton>
      </div>
    </main>
  );
}
