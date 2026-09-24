import { useId, useRef, useState, type DragEvent } from "react";
import { ExternalLink, ImagePlus, Pencil, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldDescription } from "@/components/ui/field";
import { PhotoEditor } from "@/components/admin/photo-editor";
import { photoAccept } from "@/lib/admin-photo";
import { cn } from "@/lib/utils";
import { maxPhotos, usePhotoSession } from "./use-photo-session";

// Product-listing style gallery: one large tile, a strip of thumbnails,
// and an add tile. Used on the sample detail page.
export function SampleGallery(props: {
  value: string[];
  onChange: (urls: string[]) => void;
  onUploadingChange: (uploading: boolean) => void;
  disabled: boolean;
}) {
  const { value } = props;
  const photos = usePhotoSession(props);
  const { session, uploading, locked, remaining } = photos;
  const [selected, setSelected] = useState(0);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const helpId = useId();
  const current = Math.min(selected, Math.max(value.length - 1, 0));
  const canAdd = !locked && remaining > 0;

  function browse() {
    if (canAdd) inputRef.current?.click();
  }

  function drop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setDragging(false);
    photos.addPhotos(Array.from(event.dataTransfer.files));
  }

  return (
    <section
      aria-labelledby={headingId}
      aria-describedby={helpId}
      className={cn(
        "flex flex-col gap-4 rounded-lg outline-2 outline-offset-4 outline-transparent transition-[outline-color] duration-150",
        dragging && canAdd && "outline-primary",
      )}
      onDragOver={(event) => {
        if (!canAdd) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={drop}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="font-sans text-sm font-medium">
          Device photos
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">
          {value.length} of {maxPhotos}
        </span>
      </div>

      {session ? (
        <PhotoEditor
          key={session.index}
          source={session.sources[session.index]}
          defaultShape={
            session.replaceIndex === undefined ? "square" : "original"
          }
          position={
            session.sources.length > 1
              ? `${session.index + 1} of ${session.sources.length}`
              : undefined
          }
          onSave={photos.savePhoto}
          onCancel={photos.finishEditing}
        />
      ) : value.length === 0 ? (
        <button
          type="button"
          disabled={!canAdd}
          onClick={browse}
          className="flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-lg border border-dashed bg-muted/30 text-muted-foreground transition-colors duration-150 hover:border-foreground/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ImagePlus className="size-8" aria-hidden />
          <span className="text-sm font-medium text-foreground">
            Add device photos
          </span>
          <span className="text-xs">Drop photos here or click to browse</span>
        </button>
      ) : (
        <figure className="group relative aspect-square overflow-hidden rounded-lg border bg-muted/30">
          <img
            src={value[current]}
            alt={`Inbound sample photo ${current + 1}`}
            className="size-full object-contain"
          />
          <figcaption className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between p-3">
            {current === 0 ? <Badge>Primary</Badge> : <span />}
            <span className="rounded-md bg-background/85 px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
              {current + 1} / {value.length}
            </span>
          </figcaption>
          <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-center justify-end gap-2 bg-linear-to-t from-background/90 to-transparent p-3 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
            {current > 0 && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={locked}
                onClick={() => {
                  photos.makePrimary(current);
                  setSelected(0);
                }}
              >
                <Star aria-hidden />
                Make primary
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={locked}
              aria-label={`Edit photo ${current + 1}`}
              onClick={() => photos.editPhoto(current)}
            >
              <Pencil aria-hidden />
              Edit
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={locked}
              aria-label={`Remove photo ${current + 1}`}
              onClick={() => {
                photos.removePhoto(current);
                setSelected(Math.max(current - 1, 0));
              }}
            >
              <Trash2 aria-hidden />
              Remove
            </Button>
            <Button
              asChild
              size="icon-sm"
              variant="secondary"
              aria-label={`Open photo ${current + 1} at full size`}
            >
              <a href={value[current]} target="_blank" rel="noreferrer">
                <ExternalLink aria-hidden />
              </a>
            </Button>
          </div>
        </figure>
      )}

      {value.length > 0 && (
        <ul aria-label="Photo thumbnails" className="grid grid-cols-5 gap-2">
          {value.map((url, index) => (
            <li key={url}>
              <button
                type="button"
                aria-label={`Show photo ${index + 1}${index === 0 ? " (primary)" : ""}`}
                aria-pressed={index === current}
                disabled={uploading}
                onClick={() => setSelected(index)}
                className="relative aspect-square w-full overflow-hidden rounded-md border bg-muted/30 transition-[border-color,box-shadow] duration-150 hover:border-foreground/40 focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:ring-1 aria-pressed:ring-primary disabled:opacity-50"
              >
                <img src={url} alt="" className="size-full object-cover" />
                {index === 0 && (
                  <Star
                    aria-hidden
                    className="absolute left-1 top-1 size-3.5 fill-primary text-primary drop-shadow"
                  />
                )}
              </button>
            </li>
          ))}
          {remaining > 0 && (
            <li>
              <button
                type="button"
                disabled={!canAdd}
                onClick={browse}
                aria-label="Add photo"
                className="flex aspect-square w-full items-center justify-center rounded-md border border-dashed text-muted-foreground transition-colors duration-150 hover:border-foreground/40 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImagePlus className="size-5" aria-hidden />
              </button>
            </li>
          )}
        </ul>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={photoAccept}
        multiple
        tabIndex={-1}
        aria-hidden
        disabled={!canAdd}
        className="sr-only"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          photos.addPhotos(files);
        }}
      />
      <FieldDescription id={helpId} aria-live="polite">
        {uploading
          ? "Finish editing or cancel before saving the sample. Completed photos are kept."
          : "The first photo is primary. HEIC supported, up to 30 MB each. Photos are cropped and optimized before upload."}
      </FieldDescription>
    </section>
  );
}
