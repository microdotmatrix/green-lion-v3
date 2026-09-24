import { ImageIcon, Link2, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUploadThing } from "@/lib/uploadthing";
import { photoAccept, validatePhoto } from "@/lib/admin-photo";
import { PhotoEditor } from "./photo-editor";

interface ProductImage {
  id: string;
  name: string;
  imageUrl: string;
}

interface ImageUploadProps {
  value: string;
  onChange: (url: string) => void;
  categoryId?: string;
  label?: string;
  description?: string;
  disabled?: boolean;
  onUploadingChange?: (busy: boolean) => void;
}

function isValidImageUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function ImageUpload({
  value,
  onChange,
  categoryId,
  label = "Image",
  description,
  disabled = false,
  onUploadingChange,
}: ImageUploadProps) {
  const [urlInput, setUrlInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const [productImages, setProductImages] = useState<ProductImage[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [fetchError, setFetchError] = useState("");

  const [source, setSource] = useState<File | string>();
  const [photoError, setPhotoError] = useState("");
  const { startUpload } = useUploadThing("imageUploader");
  const mounted = useRef(false);

  // Responsive dialogs can remount their contents when the viewport changes.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      onUploadingChange?.(false);
    };
  }, [onUploadingChange]);

  function beginEditing(next: File | string) {
    if (disabled || source) return;
    setPhotoError("");
    try {
      if (typeof next !== "string") validatePhoto(next);
      setSource(next);
      onUploadingChange?.(true);
    } catch (error) {
      setPhotoError(
        error instanceof Error ? error.message : "Choose a valid photo.",
      );
    }
  }

  function finishEditing() {
    setSource(undefined);
    onUploadingChange?.(false);
  }

  async function savePhoto(file: File) {
    if (!mounted.current) return;
    const result = await startUpload([file]);
    if (!mounted.current) return;
    if (!result?.[0]?.ufsUrl)
      throw new Error("Photo upload failed. Your selection is ready to retry.");
    onChange(result[0].ufsUrl);
    finishEditing();
  }

  // Fetch products with images when categoryId changes
  useEffect(() => {
    if (!categoryId) {
      setProductImages([]);
      setFetchError("");
      return;
    }

    const abortController = new AbortController();
    setIsLoadingProducts(true);
    setFetchError("");

    fetch(`/api/admin/products?categoryId=${categoryId}&limit=100`, {
      signal: abortController.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        const products = data.products || [];
        const withImages = products
          .filter((p: any) => p.images && p.images.length > 0)
          .map((p: any) => ({
            id: p.id,
            name: p.name,
            imageUrl: p.images[0],
          }));
        setProductImages(withImages);
      })
      .catch((err) => {
        if (err.name !== "AbortError") {
          console.error("Failed to fetch products:", err);
          setFetchError("Failed to load products");
          setProductImages([]);
        }
      })
      .finally(() => setIsLoadingProducts(false));

    return () => abortController.abort();
  }, [categoryId]);

  const handleUrlSubmit = () => {
    if (disabled) return;
    const trimmedUrl = urlInput.trim();
    if (!trimmedUrl) return;

    if (!isValidImageUrl(trimmedUrl)) {
      setUrlError("Please enter a valid URL starting with http:// or https://");
      return;
    }

    setUrlError("");
    onChange(trimmedUrl);
    setUrlInput("");
  };

  const handleRemove = () => {
    onChange("");
  };

  const handleProductSelect = (productId: string) => {
    const product = productImages.find((p) => p.id === productId);
    if (product) {
      onChange(product.imageUrl);
    }
  };

  if (source) {
    return (
      <PhotoEditor
        source={source}
        onSave={savePhoto}
        onCancel={finishEditing}
      />
    );
  }

  // If there's already a value, show the preview with remove option
  if (value) {
    return (
      <div className="flex flex-col items-start gap-2">
        {label && <Label>{label}</Label>}
        <div className="relative inline-block">
          <img
            src={value}
            alt="Selected"
            className="h-32 w-32 rounded-lg object-cover border"
          />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute -top-2 -right-2 h-6 w-6"
            onClick={handleRemove}
            disabled={disabled}
            aria-label="Remove image"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={() => beginEditing(value)}
        >
          Edit image
        </Button>
        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}
      </div>
    );
  }

  // No value - show the upload options
  return (
    <div className="space-y-2">
      {label && <Label>{label}</Label>}
      <Tabs defaultValue="upload" className="w-full">
        <TabsList>
          <TabsTrigger value="upload" className="gap-1.5">
            <Upload className="h-3.5 w-3.5" />
            Upload
          </TabsTrigger>
          <TabsTrigger value="url" className="gap-1.5">
            <Link2 className="h-3.5 w-3.5" />
            URL
          </TabsTrigger>
          {categoryId && (
            <TabsTrigger value="products" className="gap-1.5">
              <ImageIcon className="h-3.5 w-3.5" />
              Products
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="upload" className="mt-3">
          <div className="flex flex-col gap-2">
            <Input
              type="file"
              accept={photoAccept}
              aria-label="Choose an image to crop and upload"
              disabled={disabled}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) beginEditing(file);
              }}
            />
            <p className="text-xs text-muted-foreground">
              HEIC supported, up to 30 MB. Crop and optimize before uploading.
            </p>
            {photoError && (
              <p role="alert" className="text-xs text-destructive">
                {photoError}
              </p>
            )}
          </div>
        </TabsContent>

        <TabsContent value="url" className="mt-3">
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input
                type="url"
                disabled={disabled}
                placeholder="https://example.com/image.jpg"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setUrlError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleUrlSubmit();
                  }
                }}
              />
              <Button
                type="button"
                onClick={handleUrlSubmit}
                disabled={disabled || !urlInput.trim()}
              >
                Add
              </Button>
            </div>
            {urlError && <p className="text-xs text-destructive">{urlError}</p>}
          </div>
        </TabsContent>

        {categoryId && (
          <TabsContent value="products" className="mt-3">
            {isLoadingProducts ? (
              <p className="text-sm text-muted-foreground">
                Loading products...
              </p>
            ) : fetchError ? (
              <p className="text-sm text-destructive">{fetchError}</p>
            ) : productImages.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No products with images in this category
              </p>
            ) : (
              <Select onValueChange={handleProductSelect} disabled={disabled}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a product image" />
                </SelectTrigger>
                <SelectContent>
                  {productImages.map((product) => (
                    <SelectItem key={product.id} value={product.id}>
                      <div className="flex items-center gap-2">
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="h-6 w-6 rounded object-cover"
                        />
                        <span className="truncate max-w-[200px]">
                          {product.name}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </TabsContent>
        )}
      </Tabs>
      {description && (
        <p className="text-xs text-muted-foreground">{description}</p>
      )}
    </div>
  );
}
