"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Button } from "@/components/app/ui";

const ExampleAnalysis = dynamic(() => import("./ExampleAnalysis"), { loading: () => <p role="status" className="mt-6 font-body text-sm text-muted">Loading the example…</p> });

/** Opens a real analysis in place; its controls stay out of the page's first download. */
export default function DeferredExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button aria-expanded={open} aria-controls="example-analysis" onClick={() => setOpen(!open)}>{open ? "Hide the example" : "See a real analysis"}</Button>
      <div id="example-analysis">{open && <ExampleAnalysis />}</div>
    </>
  );
}
