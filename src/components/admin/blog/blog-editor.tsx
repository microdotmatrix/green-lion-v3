import { PageSeoFields } from "@/components/admin/seo/page-seo-fields";
import { pageSeoSchema, type PageSeo } from "@/lib/seo/page-seo";
import { ImageUpload } from "@/components/admin/image-upload";
import { QueryProvider } from "@/components/providers/query-provider";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import * as React from "react";
import { CategoryCombobox } from "./category-combobox";
import { DeleteBlogDialog } from "./delete-blog-dialog";
import {
  useBlogCategories,
  useBlogMutations,
  useBlogPost,
  useCategoryMutations,
} from "./hooks";
import type { BlogPostFormData } from "./types";

interface BlogEditorProps {
  mode: "create" | "edit";
  postId?: string;
}

const BlogRichTextEditor = React.lazy(async () => {
  const module = await import("./blog-rich-text-editor");
  return { default: module.BlogRichTextEditor };
});

interface PlainTextFallbackProps {
  value: string;
  onChange: (value: string) => void;
  message?: string;
}

function PlainTextEditorFallback({
  value,
  onChange,
  message,
}: PlainTextFallbackProps) {
  return (
    <div className="space-y-3 rounded-md border p-4">
      {message ? (
        <p className="text-sm text-muted-foreground">{message}</p>
      ) : null}
      <Textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={16}
        className="min-h-[400px]"
        placeholder="Write your post content here..."
      />
    </div>
  );
}

class BlogEditorErrorBoundary extends React.Component<
  React.PropsWithChildren<{ fallback: React.ReactNode }>,
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override componentDidCatch(error: unknown) {
    console.error("Failed to load blog rich text editor", error);
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }

    return this.props.children;
  }
}

function BlogEditorInner({ mode, postId }: BlogEditorProps) {
  const { data: existingPost } = useBlogPost(
    mode === "edit" ? postId : undefined,
  );
  const { data: categories = [] } = useBlogCategories();
  const { createPostMut, updatePostMut, deletePostMut } = useBlogMutations();
  const { createCategoryMut } = useCategoryMutations();

  // Form state
  const [seo, setSeo] = React.useState<PageSeo>({});
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [excerpt, setExcerpt] = React.useState("");
  const [photoBusy, setPhotoBusy] = React.useState(false);
  const [coverImageUrl, setCoverImageUrl] = React.useState("");
  const [categoryId, setCategoryId] = React.useState<string | undefined>(
    undefined,
  );
  const [status, setStatus] = React.useState<"draft" | "published">("draft");
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);

  // Prefill form when editing and data loads
  const prefilled = React.useRef(false);
  React.useEffect(() => {
    if (mode === "edit" && existingPost && !prefilled.current) {
      prefilled.current = true;
      setSeo(existingPost.seo ?? {});
      setTitle(existingPost.title);
      setBody(existingPost.body);
      setExcerpt(existingPost.excerpt);
      setCoverImageUrl(existingPost.coverImageUrl ?? "");
      setCategoryId(existingPost.categoryId ?? undefined);
      setStatus(existingPost.status);
    }
  }, [mode, existingPost]);

  const invalidSeo = !pageSeoSchema.safeParse(seo).success;
  const handleSave = () => {
    if (photoBusy || invalidSeo) return;
    const formData: BlogPostFormData = {
      title,
      seo,
      body,
      excerpt,
      status,
      ...(coverImageUrl ? { coverImageUrl } : {}),
      ...(categoryId ? { categoryId } : {}),
    };

    if (mode === "create") {
      createPostMut.mutate(formData, {
        onSuccess: () => {
          window.location.href = "/admin/blog";
        },
      });
    } else {
      updatePostMut.mutate({ id: postId!, data: formData });
    }
  };

  const isSaving = createPostMut.isPending || updatePostMut.isPending;
  const isDeleting = deletePostMut.isPending;
  const pageTitle = mode === "create" ? "New Post" : "Edit Post";

  return (
    <>
      {/* Header bar - sticky */}
      <div className="sticky -top-3 z-20 -mx-3 mb-6 flex flex-col gap-3 border-b bg-background px-3 py-4 sm:-mx-4 sm:flex-row sm:items-center sm:justify-between sm:px-4 md:-top-6 md:-mx-6 md:px-6">
        <h1 className="text-2xl font-bold">{pageTitle}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {mode === "edit" ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => setShowDeleteDialog(true)}
              disabled={isDeleting || isSaving || photoBusy}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          ) : null}
          <a
            href="/admin/blog"
            className={buttonVariants({ variant: "outline" })}
          >
            Cancel
          </a>
          <Button
            type="button"
            onClick={handleSave}
            disabled={
              isSaving || isDeleting || photoBusy || !title.trim() || invalidSeo
            }
          >
            {photoBusy
              ? "Finish photo editing…"
              : isSaving
                ? "Saving..."
                : "Save"}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-6 pb-12">
        {/* Title */}
        <div className="space-y-1.5">
          <Label htmlFor="blog-title">Title</Label>
          <Input
            id="blog-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Post title"
            className="text-lg font-medium"
          />
        </div>

        {/* Status + Category row */}
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5 min-w-[160px]">
            <Label>Status</Label>
            <Select
              value={status}
              onValueChange={(v) => setStatus(v as "draft" | "published")}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 flex-1 min-w-[200px]">
            <Label>Category</Label>
            <CategoryCombobox
              value={categoryId}
              onChange={(id) => setCategoryId(id || undefined)}
              categories={categories}
              onCreateCategory={async (name) => {
                const cat = await createCategoryMut.mutateAsync({ name });
                return cat;
              }}
            />
          </div>
        </div>

        {/* Excerpt */}
        <div className="space-y-1.5">
          <Label htmlFor="blog-excerpt">Excerpt</Label>
          <Textarea
            id="blog-excerpt"
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            placeholder="Brief summary of the post... (If left empty, a truncated clip of the first paragraph will be used)"
            rows={3}
          />
        </div>

        {/* Editor */}
        <div className="space-y-1.5">
          <Label>Content</Label>
          <BlogEditorErrorBoundary
            fallback={
              <PlainTextEditorFallback
                value={body}
                onChange={setBody}
                message="The rich text editor could not load, so the content field has fallen back to a plain textarea."
              />
            }
          >
            <React.Suspense
              fallback={
                <PlainTextEditorFallback
                  value={body}
                  onChange={setBody}
                  message="Loading the rich text editor..."
                />
              }
            >
              <BlogRichTextEditor value={body} onChange={setBody} />
            </React.Suspense>
          </BlogEditorErrorBoundary>
        </div>

        {/* Cover image */}
        <ImageUpload
          onUploadingChange={setPhotoBusy}
          disabled={isSaving || isDeleting}
          value={coverImageUrl}
          onChange={setCoverImageUrl}
          label="Cover Image"
          description="Recommended: 1200x630px, JPG or PNG"
        />

        <PageSeoFields value={seo} onChange={setSeo} />

        <DeleteBlogDialog
          open={showDeleteDialog}
          onOpenChange={setShowDeleteDialog}
          post={
            mode === "edit" && postId
              ? {
                  id: postId,
                  title: title || existingPost?.title || "this post",
                }
              : null
          }
          onConfirm={(id) => {
            deletePostMut.mutate(id, {
              onSuccess: () => {
                setShowDeleteDialog(false);
                window.location.href = "/admin/blog";
              },
            });
          }}
          isPending={isDeleting}
        />
      </div>
    </>
  );
}

export function BlogEditor(props: BlogEditorProps) {
  return (
    <QueryProvider>
      <BlogEditorInner {...props} />
    </QueryProvider>
  );
}
