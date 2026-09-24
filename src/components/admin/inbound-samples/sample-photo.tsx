import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhotoEditor } from "@/components/admin/photo-editor";
import { photoAccept, validatePhoto } from "@/lib/admin-photo";
import { useUploadThing } from "@/lib/uploadthing";

const maxPhotos = 5;

interface PhotoSession {
  sources: (File | string)[];
  index: number;
  photos: string[];
  replaceIndex?: number;
}

export function SamplePhoto({
  value,
  onChange,
  onUploadingChange,
  disabled,
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  onUploadingChange: (uploading: boolean) => void;
  disabled: boolean;
}) {
  const [session, setSession] = useState<PhotoSession>();
  const uploading = !!session;
  const { startUpload } = useUploadThing("imageUploader");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      onUploadingChange(false);
    };
  }, [onUploadingChange]);

  function editPhotos(files: File[]) {
    if (disabled || session) return;
    if (files.length > maxPhotos - value.length) {
      toast.error(`You can add up to ${maxPhotos} photos in total.`);
      return;
    }
    try {
      files.forEach(validatePhoto);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Choose a valid photo.",
      );
      return;
    }
    setSession({ sources: files, index: 0, photos: [...value] });
    onUploadingChange(true);
  }

  function finishEditing() {
    setSession(undefined);
    onUploadingChange(false);
  }

  async function savePhoto(file: File) {
    if (!session || !mounted.current) return;
    const result = await startUpload([file]);
    if (!mounted.current) return;
    if (!result?.[0]?.ufsUrl)
      throw new Error("Photo upload failed. Your selection is ready to retry.");
    const photos = [...session.photos];
    if (session.replaceIndex !== undefined)
      photos[session.replaceIndex] = result[0].ufsUrl;
    else photos.push(result[0].ufsUrl);
    onChange(photos);
    if (session.index + 1 < session.sources.length)
      setSession({ ...session, photos, index: session.index + 1 });
    else finishEditing();
  }

  return (
    <Field>
      <FieldLabel htmlFor="sample-photo">Device photos</FieldLabel>
      {value.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {value.map((url, index) => (
            <div key={url} className="overflow-hidden rounded-md border">
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open photo ${index + 1} at full size`}
              >
                <img
                  src={url}
                  alt={`Inbound sample photo ${index + 1}`}
                  className="aspect-square w-full object-contain"
                />
              </a>
              <div className="flex flex-wrap items-center gap-1 border-t p-2">
                {index === 0 ? (
                  <span className="mr-auto text-xs font-medium">Primary</span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={disabled || uploading}
                    onClick={() =>
                      onChange([url, ...value.filter((photo) => photo !== url)])
                    }
                  >
                    Make primary
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploading}
                  aria-label={`Edit photo ${index + 1}`}
                  onClick={() => {
                    setSession({
                      sources: [url],
                      index: 0,
                      photos: [...value],
                      replaceIndex: index,
                    });
                    onUploadingChange(true);
                  }}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={disabled || uploading}
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() =>
                    onChange(value.filter((photo) => photo !== url))
                  }
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      {session && (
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
          onSave={savePhoto}
          onCancel={finishEditing}
        />
      )}
      <Input
        id="sample-photo"
        type="file"
        accept={photoAccept}
        multiple
        disabled={disabled || uploading || value.length >= maxPhotos}
        aria-describedby="sample-photo-help"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) editPhotos(files);
        }}
      />
      <FieldDescription id="sample-photo-help" aria-live="polite">
        {uploading
          ? "Finish editing or cancel before saving the sample. Completed photos are kept."
          : `${value.length} of ${maxPhotos} photos. The first photo is primary. HEIC supported, up to 30 MB each. Photos are cropped and optimized before upload.`}
      </FieldDescription>
    </Field>
  );
}
