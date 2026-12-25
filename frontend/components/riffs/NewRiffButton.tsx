"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/app/ui";
import { errorMessage } from "@/lib/client-api";
import { useCreateRiff } from "@/lib/queries/riffs";

/** Creates an empty riff and opens it ready to record. */
export default function NewRiffButton({ userId }: { userId: string }) {
  const router = useRouter();
  const create = useCreateRiff(userId);
  const start = () => create.mutate({ title: `Idea ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}` }, { onSuccess: (r) => router.push(`/riffs/${r.id}?record=1`) });
  return (
    <div>
      <Button variant="primary" icon="plus" disabled={create.isPending} onClick={start}>{create.isPending ? "Creating…" : "New riff"}</Button>
      {create.error && <p role="alert" className="mt-2 font-body text-sm text-danger">{errorMessage(create.error)}</p>}
    </div>
  );
}
