import { useEffect, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import {
  sampleEvidenceChanged,
  sampleInputSchema,
  sampleStatusLabels,
  type InboundSample,
  type SampleInput,
} from "@/lib/inbound-samples";
import { sampleDate, sampleRequest } from "./api";
import { SampleDecision } from "./sample-decision";
import { SampleEditorBar } from "./sample-editor-bar";
import { SampleFormFields, sampleFields } from "./sample-form-fields";
import { SampleGallery } from "./sample-gallery";

const formId = "sample-editor-form";

export function SampleDetailPage({
  sampleId,
  reviewerName,
}: {
  sampleId?: string;
  reviewerName: string;
}) {
  const query = useQuery({
    queryKey: ["inbound-sample", sampleId],
    queryFn: () => sampleRequest<InboundSample>(`/${sampleId}`),
    enabled: !!sampleId,
  });
  if (sampleId && query.isPending)
    return (
      <div
        role="status"
        aria-label="Loading sample"
        className="grid w-full grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,44rem)_minmax(0,52rem)] lg:gap-10"
      >
        <Skeleton className="aspect-square w-full" />
        <div className="flex flex-col gap-6">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  if (sampleId && query.isError)
    return (
      <Alert variant="destructive">
        <AlertTitle>Could not load sample</AlertTitle>
        <AlertDescription>
          {query.error.message}
          <div className="mt-3 flex gap-3">
            <Button variant="outline" onClick={() => query.refetch()}>
              Try again
            </Button>
            <Button variant="outline" asChild>
              <a href="/admin/inbound-samples">Back to samples</a>
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    );
  return <SampleEditor initial={query.data} reviewerName={reviewerName} />;
}

function SampleEditor({
  initial,
  reviewerName,
}: {
  initial?: InboundSample;
  reviewerName: string;
}) {
  const [sample, setSample] = useState(initial);
  const [form, setForm] = useState<SampleInput>(() => sampleFields(initial));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof SampleInput, string>>
  >({});
  const queryClient = useQueryClient();
  const dirty = sampleEvidenceChanged(sampleFields(sample), form);
  const busy = saving || uploading;

  useEffect(() => {
    if (!dirty && !busy) return;
    const preventLoss = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", preventLoss);
    return () => window.removeEventListener("beforeunload", preventLoss);
  }, [dirty, busy]);

  function setField<K extends keyof SampleInput>(
    key: K,
    value: SampleInput[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: undefined }));
  }

  function setPhotos(photos: string[]) {
    setForm((current) => ({
      ...current,
      imageUrl: photos[0] ?? "",
      additionalImageUrls: photos.slice(1),
    }));
    setFieldErrors((current) => ({
      ...current,
      imageUrl: undefined,
      additionalImageUrls: undefined,
    }));
  }

  async function persistReview(approved: boolean | null) {
    if (!sample || busy || dirty) return;
    setSaving(true);
    setError("");
    try {
      const updated = await sampleRequest<InboundSample>(
        `/${sample.id}/review`,
        {
          method: "POST",
          body: JSON.stringify({ approved, version: sample.version }),
        },
      );
      setSample(updated);
      queryClient.invalidateQueries({ queryKey: ["inbound-samples"] });
      toast.success(
        approved === null
          ? "Decision cleared"
          : approved
            ? "Sample approved"
            : "Sample marked not approved",
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save the decision.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = sampleInputSchema.safeParse(form);
    if (!parsed.success) {
      const errors: Partial<Record<keyof SampleInput, string>> = {};
      for (const issue of parsed.error.issues)
        errors[issue.path[0] as keyof SampleInput] = issue.message;
      setFieldErrors(errors);
      setError("Please correct the highlighted fields.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const updated = await sampleRequest<InboundSample>(
        sample ? `/${sample.id}` : "",
        {
          method: sample ? "PUT" : "POST",
          body: JSON.stringify({
            ...parsed.data,
            ...(sample ? { version: sample.version } : {}),
          }),
        },
      );
      const wasNew = !sample;
      setSample(updated);
      setForm(sampleFields(updated));
      setFieldErrors({});
      queryClient.invalidateQueries({ queryKey: ["inbound-samples"] });
      if (wasNew)
        window.history.replaceState(
          null,
          "",
          `/admin/inbound-samples/${updated.id}`,
        );
      toast.success(wasNew ? "Sample received" : "Sample saved");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not save the sample.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <SampleEditorBar
        sample={sample}
        formId={formId}
        dirty={dirty}
        saving={saving}
        uploading={uploading}
      />
      <header className="flex flex-col gap-3">
        <h1 className="text-3xl font-bold tracking-tight">
          {sample ? sample.partNumber : "Receive a sample"}
        </h1>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-muted-foreground">
            {sample
              ? `${sample.manufacturer} · Received ${sampleDate(sample.createdAt)} by ${sample.uploaderName}`
              : "Start with the manufacturer and part number. Add a photo and specs as available."}
          </p>
          {sample && (
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">
                {sampleStatusLabels[sample.status]}
              </Badge>
              <Badge variant={sample.approved === true ? "default" : "outline"}>
                {sample.approved == null
                  ? "Awaiting decision"
                  : sample.approved
                    ? "Approved"
                    : "Not approved"}
              </Badge>
            </div>
          )}
        </div>
      </header>
      {error && (
        <Alert variant="destructive">
          <AlertTitle>Could not save changes</AlertTitle>
          <AlertDescription>
            {error}
            <Button
              type="button"
              variant="outline"
              className="mt-3 w-fit"
              onClick={() => window.location.reload()}
            >
              Reload sample
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,11fr)_minmax(0,13fr)] lg:gap-10 xl:gap-14 min-[112.5rem]:grid-cols-[minmax(0,11fr)_minmax(0,13fr)_minmax(0,7fr)]">
        <div className="lg:sticky lg:top-12 lg:row-span-2 lg:max-h-[calc(100svh-10rem)] lg:max-w-[min(44rem,(100svh-18rem)/1.2)] lg:overflow-y-auto lg:pr-1 min-[112.5rem]:row-span-1">
          <SampleGallery
            value={
              form.imageUrl ? [form.imageUrl, ...form.additionalImageUrls] : []
            }
            onChange={setPhotos}
            onUploadingChange={setUploading}
            disabled={saving}
          />
        </div>
        <form id={formId} onSubmit={save} className="lg:max-w-[52rem]">
          <fieldset disabled={saving} className="min-w-0">
            <legend className="sr-only">Sample details</legend>
            <FieldGroup>
              <SampleFormFields
                form={form}
                fieldErrors={fieldErrors}
                setField={setField}
                disabled={saving}
              />
              {sample?.approved !== null &&
                sample?.approved !== undefined &&
                dirty && (
                  <Alert>
                    <AlertTitle>A fresh review will be needed</AlertTitle>
                    <AlertDescription>
                      Saving changes to this sample clears its previous approval
                      decision.
                    </AlertDescription>
                  </Alert>
                )}
            </FieldGroup>
          </fieldset>
        </form>
        <div className="lg:col-start-2 lg:max-w-[52rem] min-[112.5rem]:sticky min-[112.5rem]:top-12 min-[112.5rem]:col-start-3 min-[112.5rem]:row-start-1 min-[112.5rem]:max-w-[24rem]">
          <SampleDecision
            sample={sample}
            reviewerName={reviewerName}
            dirty={dirty}
            busy={busy}
            onDecide={(approved) => void persistReview(approved)}
          />
        </div>
      </div>
    </div>
  );
}
