import { useEffect, useId, useState } from "react";
import ReactCrop, {
  centerCrop,
  makeAspectCrop,
  type PercentCrop,
} from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  exportPhoto,
  fitPhoto,
  photoCropPixels,
  preparePhoto,
  type PreparedPhoto,
} from "@/lib/admin-photo";

type CropShape = "square" | "original" | "free";
const fullCrop: PercentCrop = {
  unit: "%",
  x: 0,
  y: 0,
  width: 100,
  height: 100,
};

export function PhotoEditor({
  source,
  defaultShape = "original",
  position,
  onSave,
  onCancel,
}: {
  source: File | string;
  defaultShape?: CropShape;
  position?: string;
  onSave: (file: File) => Promise<void>;
  onCancel: () => void;
}) {
  const [photo, setPhoto] = useState<PreparedPhoto>();
  const [crop, setCrop] = useState<PercentCrop>(fullCrop);
  const [shape, setShape] = useState<CropShape>(defaultShape);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const helpId = useId();

  useEffect(() => {
    let cancelled = false;
    let prepared: PreparedPhoto | undefined;
    setPhoto(undefined);
    setError("");
    setShape(defaultShape);
    preparePhoto(source)
      .then((result) => {
        prepared = result;
        if (cancelled) {
          URL.revokeObjectURL(result.url);
          return;
        }
        setPhoto(result);
        setCrop(defaultShape === "square" ? squareCrop(result) : fullCrop);
      })
      .catch((reason) => {
        if (!cancelled)
          setError(
            reason instanceof Error
              ? reason.message
              : "Could not open this photo.",
          );
      });
    return () => {
      cancelled = true;
      if (prepared) URL.revokeObjectURL(prepared.url);
    };
  }, [source, defaultShape]);

  function squareCrop(image: PreparedPhoto) {
    return centerCrop(
      makeAspectCrop({ unit: "%", width: 100 }, 1, image.width, image.height),
      image.width,
      image.height,
    );
  }

  function changeShape(next: string) {
    if (!photo || !next) return;
    setShape(next as CropShape);
    setCrop(next === "square" ? squareCrop(photo) : fullCrop);
  }

  async function save() {
    if (!photo || saving) return;
    setSaving(true);
    setError("");
    try {
      await onSave(await exportPhoto(photo, crop));
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Photo upload failed. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  let output: { width: number; height: number } | undefined;
  if (photo) {
    try {
      const area = photoCropPixels(crop, photo.width, photo.height);
      output = fitPhoto(area.width, area.height);
    } catch {
      /* An empty selection disables saving until a crop is drawn. */
    }
  }

  return (
    <section
      aria-label="Photo editor"
      data-vaul-no-drag
      className="flex min-w-0 flex-col gap-3 rounded-md border p-3"
      aria-busy={saving}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          Crop photo{position ? ` · ${position}` : ""}
        </p>
        {photo && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={saving}
            onClick={() => changeShape(shape)}
          >
            Reset crop
          </Button>
        )}
      </div>
      {photo ? (
        <>
          <Field>
            <FieldLabel>Crop shape</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={shape}
              onValueChange={changeShape}
              disabled={saving}
              aria-label="Crop shape"
            >
              <ToggleGroupItem value="square" type="button">
                Square
              </ToggleGroupItem>
              <ToggleGroupItem value="original" type="button">
                Original
              </ToggleGroupItem>
              <ToggleGroupItem value="free" type="button">
                Free
              </ToggleGroupItem>
            </ToggleGroup>
            <FieldDescription id={helpId}>
              Drag the edges to crop. Use arrow keys when the selection is
              focused.
            </FieldDescription>
          </Field>
          <div className="flex min-w-0 justify-center overflow-hidden rounded bg-muted">
            <ReactCrop
              crop={crop}
              onChange={(_, percent) => setCrop(percent)}
              aspect={
                shape === "square"
                  ? 1
                  : shape === "original"
                    ? photo.width / photo.height
                    : undefined
              }
              keepSelection
              disabled={saving}
              ruleOfThirds
              aria-describedby={helpId}
            >
              <img
                src={photo.url}
                alt="Photo to crop"
                className="block max-h-[45vh] max-w-full"
              />
            </ReactCrop>
          </div>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {output
              ? `${output.width} × ${output.height} px. Optimized for the web.`
              : "Select an area to crop."}
          </p>
        </>
      ) : !error ? (
        <div role="status" className="flex flex-col gap-2">
          <Skeleton className="h-48 w-full" />
          <p className="text-sm text-muted-foreground">
            Preparing photo… HEIC images may take a moment.
          </p>
        </div>
      ) : null}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="button"
          disabled={!photo || !output || saving}
          onClick={() => void save()}
        >
          {saving ? "Optimizing and uploading…" : "Use photo"}
        </Button>
      </div>
    </section>
  );
}
