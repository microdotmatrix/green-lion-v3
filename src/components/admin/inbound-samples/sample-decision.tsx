import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { InboundSample } from "@/lib/inbound-samples";
import { sampleDate } from "./api";

export function SampleDecision({
  sample,
  reviewerName,
  dirty,
  busy,
  onDecide,
}: {
  sample?: InboundSample;
  reviewerName: string;
  dirty: boolean;
  busy: boolean;
  onDecide: (approved: boolean | null) => void;
}) {
  const ready = !!sample && !busy && !dirty && sample.status === "evaluated";
  return (
    <section
      aria-labelledby="final-approval"
      className="flex flex-col gap-4 rounded-lg border bg-card p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="final-approval" className="font-sans text-base font-medium">
          Final approval
        </h2>
        <Badge variant={sample?.approved === true ? "default" : "outline"}>
          {sample?.approved == null
            ? "Awaiting decision"
            : sample.approved
              ? "Approved"
              : "Not approved"}
        </Badge>
      </div>
      {sample?.reviewerName && sample.reviewedAt ? (
        <p className="text-sm">
          {sample.reviewerName}{" "}
          {sample.approved ? "approved" : "did not approve"} this sample on{" "}
          {sampleDate(sample.reviewedAt)}.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          {!sample
            ? "Save the sample first."
            : dirty
              ? "Save your changes before recording a decision."
              : sample.status !== "evaluated"
                ? "Complete testing and save the status as Evaluated to record a decision."
                : `Your decision will be recorded as ${reviewerName}.`}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button
          type="button"
          disabled={!ready || sample.approved === true}
          onClick={() => onDecide(true)}
        >
          Yes, approve
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!ready || sample.approved === false}
          onClick={() => onDecide(false)}
        >
          No, do not approve
        </Button>
        {sample?.approved != null && (
          <Button
            type="button"
            variant="ghost"
            disabled={busy || dirty}
            onClick={() => onDecide(null)}
          >
            Clear decision
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Approved samples are ready for manual catalog entry. Full product
        specifications are added in Products.
      </p>
      {sample?.approved === true && (
        <Button asChild variant="outline" className="w-fit">
          <a href="/admin/products">Open Products</a>
        </Button>
      )}
    </section>
  );
}
