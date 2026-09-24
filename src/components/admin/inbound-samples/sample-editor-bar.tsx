import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { InboundSample } from "@/lib/inbound-samples";

// Sticky action bar. Spans the admin main area edge to edge.
export function SampleEditorBar({
  sample,
  formId,
  dirty,
  saving,
  uploading,
}: {
  sample?: InboundSample;
  formId: string;
  dirty: boolean;
  saving: boolean;
  uploading: boolean;
}) {
  const busy = saving || uploading;
  return (
    <div className="sticky -top-3 z-10 -mx-3 -mt-3 border-b bg-background px-3 sm:-top-4 sm:-mx-4 sm:-mt-4 sm:px-4 md:-top-6 md:-mx-6 md:-mt-6 md:px-6">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3">
        <Button asChild variant="ghost" size="icon-sm">
          <a href="/admin/inbound-samples" aria-label="Back to inbound samples">
            <ArrowLeft aria-hidden />
          </a>
        </Button>
        <div className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate text-sm font-medium">
            {sample ? sample.partNumber : "Receive a sample"}
          </span>
          {sample && (
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">
              {sample.manufacturer}
            </span>
          )}
        </div>
        {sample && (
          <span
            aria-live="polite"
            className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"
          >
            <span
              aria-hidden
              className={cn(
                "size-1.5 rounded-full",
                dirty ? "bg-amber-400" : "bg-primary",
              )}
            />
            {dirty ? "Unsaved changes" : "All changes saved"}
          </span>
        )}
        <Button
          type="submit"
          form={formId}
          size="sm"
          disabled={busy || (!!sample && !dirty)}
        >
          {saving
            ? "Saving…"
            : uploading
              ? "Finish photo editing…"
              : sample
                ? "Save changes"
                : "Receive sample"}
        </Button>
      </div>
    </div>
  );
}
