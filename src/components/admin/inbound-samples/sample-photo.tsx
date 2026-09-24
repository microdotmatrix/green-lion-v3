import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useUploadThing } from "@/lib/uploadthing";

const maxPhotos = 5;
const maxPhotoSize = 4 * 1024 * 1024;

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
  const [uploading, setUploading] = useState(false);
  const { startUpload } = useUploadThing("imageUploader");

  async function uploadPhotos(files: File[]) {
    if (files.length > maxPhotos - value.length) {
      toast.error(`You can add up to ${maxPhotos} photos in total.`);
      return;
    }
    if (
      files.some(
        (file) => !file.type.startsWith("image/") || file.size > maxPhotoSize,
      )
    ) {
      toast.error("Choose images no larger than 4 MB each.");
      return;
    }

    setUploading(true);
    onUploadingChange(true);
    const photos = [...value];
    try {
      // The shared image uploader accepts one file per request.
      for (const file of files) {
        const result = await startUpload([file]);
        if (!result?.[0]?.ufsUrl)
          throw new Error("A photo could not be uploaded. Please try again.");
        photos.push(result[0].ufsUrl);
        onChange([...photos]);
      }
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Photo upload failed. Please try again.",
      );
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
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
      <Input
        id="sample-photo"
        type="file"
        accept="image/*"
        multiple
        disabled={disabled || uploading || value.length >= maxPhotos}
        aria-describedby="sample-photo-help"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          if (files.length) void uploadPhotos(files);
        }}
      />
      <FieldDescription id="sample-photo-help" aria-live="polite">
        {uploading
          ? "Uploading photos…"
          : `${value.length} of ${maxPhotos} photos. The first photo is primary. Each image can be up to 4 MB.`}
      </FieldDescription>
    </Field>
  );
}
