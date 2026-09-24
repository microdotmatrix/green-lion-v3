import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SampleFormDialog } from "@/components/admin/inbound-samples/sample-form-dialog";
import { SamplePhoto } from "@/components/admin/inbound-samples/sample-photo";
import { ImageUpload } from "@/components/admin/image-upload";
import { Button } from "@/components/ui/button";
import * as photoTools from "@/lib/admin-photo";
import "@/styles/global.css";

window.photoTools = photoTools;
const queryClient = new QueryClient();
function App() {
  const [photos, setPhotos] = useState([]);
  const [image, setImage] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const shared = new URLSearchParams(location.search).has("shared");
  if (new URLSearchParams(location.search).has("dialog")) {
    return (
      <QueryClientProvider client={queryClient}>
        <SampleFormDialog open={open} onOpenChange={setOpen} />
      </QueryClientProvider>
    );
  }
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 p-4">
      <h1 className="text-2xl font-semibold">Receive a sample</h1>
      <form
        onSubmit={(event) => event.preventDefault()}
        className="flex flex-col gap-6"
      >
        {shared ? (
          <ImageUpload
            value={image}
            onChange={setImage}
            onUploadingChange={setBusy}
          />
        ) : (
          <SamplePhoto
            value={photos}
            onChange={setPhotos}
            onUploadingChange={setBusy}
            disabled={false}
          />
        )}
        <Button type="submit" disabled={busy}>
          Save sample
        </Button>
      </form>
      <output aria-label="Photo URLs">
        {JSON.stringify(shared ? [image] : photos)}
      </output>
      <Toaster />
    </main>
  );
}
createRoot(document.getElementById("root")).render(<App />);
