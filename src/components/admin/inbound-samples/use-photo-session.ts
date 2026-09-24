import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { validatePhoto } from "@/lib/admin-photo";
import { useUploadThing } from "@/lib/uploadthing";

export const maxPhotos = 5;

export interface PhotoSession {
  sources: (File | string)[];
  index: number;
  photos: string[];
  replaceIndex?: number;
}

export function usePhotoSession({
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
  const { startUpload } = useUploadThing("imageUploader");
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      onUploadingChange(false);
    };
  }, [onUploadingChange]);

  const uploading = !!session;
  const locked = disabled || uploading;
  const remaining = maxPhotos - value.length;

  function addPhotos(files: File[]) {
    if (locked || files.length === 0) return;
    if (files.length > remaining) {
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

  function editPhoto(index: number) {
    if (locked || !value[index]) return;
    setSession({
      sources: [value[index]],
      index: 0,
      photos: [...value],
      replaceIndex: index,
    });
    onUploadingChange(true);
  }

  function removePhoto(index: number) {
    if (locked) return;
    onChange(value.filter((_, position) => position !== index));
  }

  function makePrimary(index: number) {
    if (locked || index === 0 || !value[index]) return;
    onChange([value[index], ...value.filter((_, i) => i !== index)]);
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

  return {
    session,
    uploading,
    locked,
    remaining,
    addPhotos,
    editPhoto,
    removePhoto,
    makePrimary,
    finishEditing,
    savePhoto,
  };
}
