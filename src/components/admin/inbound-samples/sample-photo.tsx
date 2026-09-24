import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhotoEditor } from "@/components/admin/photo-editor";
import { photoAccept } from "@/lib/admin-photo";
import { maxPhotos, usePhotoSession } from "./use-photo-session";

// Compact photo list used inside the "receive a sample" drawer.
export function SamplePhoto(props: {
  value: string[];
  onChange: (urls: string[]) => void;
  onUploadingChange: (uploading: boolean) => void;
  disabled: boolean;
}) {
  const { value } = props;
  const photos = usePhotoSession(props);
  const { session, uploading, locked } = photos;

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
                    disabled={locked}
                    onClick={() => photos.makePrimary(index)}
                  >
                    Make primary
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={locked}
                  aria-label={`Edit photo ${index + 1}`}
                  onClick={() => photos.editPhoto(index)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={locked}
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => photos.removePhoto(index)}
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
          onSave={photos.savePhoto}
          onCancel={photos.finishEditing}
        />
      )}
      <Input
        id="sample-photo"
        type="file"
        accept={photoAccept}
        multiple
        disabled={locked || value.length >= maxPhotos}
        aria-describedby="sample-photo-help"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          photos.addPhotos(files);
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
