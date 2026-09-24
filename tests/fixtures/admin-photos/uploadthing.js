// Only the test server aliases this module. No storage or database writes.
export function useUploadThing() {
  return {
    async startUpload(files) {
      window.uploadAttempts = (window.uploadAttempts || 0) + 1;
      if (window.failNextUpload) {
        window.failNextUpload = false;
        throw new Error("Simulated upload failure. Try again.");
      }
      const file = files[0];
      const bitmap = await createImageBitmap(file);
      const ufsUrl = URL.createObjectURL(file);
      (window.uploadedPhotos ||= []).push({
        name: file.name,
        type: file.type,
        size: file.size,
        width: bitmap.width,
        height: bitmap.height,
        url: ufsUrl,
      });
      bitmap.close();
      return [{ ufsUrl }];
    },
  };
}
