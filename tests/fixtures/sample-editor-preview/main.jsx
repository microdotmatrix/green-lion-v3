import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import { AdminLayout } from "@/components/admin/admin-layout";
import { AdminInboundSampleDetailPage } from "@/components/admin/pages/admin-inbound-samples-page";
import "@/styles/global.css";

const params = new URLSearchParams(location.search);
const photoCount = Number(params.get("photos") ?? "3");
const photos = ["a", "b", "c", "d", "e"]
  .slice(0, photoCount)
  .map(
    (name) =>
      `${location.origin}/tests/fixtures/sample-editor-preview/${name}.png`,
  );
const sample = {
  id: "preview",
  version: 1,
  manufacturer: "Shenzhen Nova Power Co.",
  partNumber: "NP-5000-C",
  imageUrl: photos[0] ?? "",
  additionalImageUrls: photos.slice(1),
  capacity: "5,000 mAh",
  voltage: "3.7 V",
  notes:
    "Pouch cell, 62 × 45 × 8 mm. Manufacturer claims 500 cycles at 80% retention.",
  testingNotes: "Measured 4,860 mAh at 0.2C. Passed drop test.",
  status: params.get("status") ?? "testing",
  uploadedBy: "u1",
  uploaderName: "Dana Reyes",
  approved: params.has("approved") ? params.get("approved") === "true" : null,
  reviewedBy: null,
  reviewerName: null,
  reviewedAt: null,
  createdAt: "2026-09-12T14:00:00.000Z",
  updatedAt: "2026-09-20T14:00:00.000Z",
};
const realFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.startsWith("/api/admin/inbound-samples"))
    return new Response(JSON.stringify(sample), {
      headers: { "Content-Type": "application/json" },
    });
  if (url.startsWith("/api/"))
    return new Response("{}", {
      headers: { "Content-Type": "application/json" },
    });
  return realFetch(input, init);
};

createRoot(document.getElementById("root")).render(
  <>
    <AdminLayout
      user={{ id: "u1", name: "John", email: "john@example.com", image: null }}
    >
      <AdminInboundSampleDetailPage sampleId="preview" reviewerName="John" />
    </AdminLayout>
    <Toaster />
  </>,
);
