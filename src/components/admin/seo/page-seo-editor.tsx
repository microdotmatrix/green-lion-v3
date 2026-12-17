import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { pageSeoSchema, type PageSeo } from "@/lib/seo/page-seo";
import { PageSeoFields } from "./page-seo-fields";

type Page = { path: string; label: string; seo: PageSeo };
const queryKey = ["admin", "page-seo"];
const endpoint = "/api/admin/page-seo";

export function PageSeoEditor({ initialPage = "/" }: { initialPage?: string }) {
  const client = useQueryClient();
  const [path, setPath] = useState(initialPage);
  const [drafts, setDrafts] = useState<Record<string, PageSeo>>({});
  const { data: pages, isError } = useQuery<Page[]>({
    queryKey,
    queryFn: async () => {
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error("Failed to load pages");
      return response.json();
    },
  });
  const save = useMutation({
    mutationFn: async (page: Pick<Page, "path" | "seo">) => {
      const response = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(page),
      });
      if (!response.ok) throw new Error("Could not save page SEO.");
      return response.json() as Promise<Pick<Page, "path" | "seo">>;
    },
    onSuccess: (saved) => {
      client.setQueryData<Page[]>(queryKey, (previous) =>
        previous?.map((page) =>
          page.path === saved.path ? { ...page, seo: saved.seo } : page,
        ),
      );
      setDrafts((current) => {
        const remaining = { ...current };
        delete remaining[saved.path];
        return remaining;
      });
      toast.success("Page SEO saved");
    },
    onError: (error) => toast.error(error.message),
  });
  if (isError) return <p role="alert">Could not load pages.</p>;
  if (!pages) return <p role="status">Loading pages…</p>;
  const seo =
    drafts[path] ?? pages.find((page) => page.path === path)?.seo ?? {};
  const canSave = Boolean(drafts[path]) && pageSeoSchema.safeParse(seo).success;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Static pages and blog categories</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (canSave && !save.isPending) save.mutate({ path, seo });
          }}
        >
          <fieldset className="space-y-5" disabled={save.isPending}>
            <div className="space-y-2">
              <Label htmlFor="seo-page">Page</Label>
              <Select value={path} onValueChange={setPath}>
                <SelectTrigger id="seo-page" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pages.map((page) => (
                    <SelectItem key={page.path} value={page.path}>
                      {page.label} ({page.path})
                      {drafts[page.path] ? " · Unsaved" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <PageSeoFields
              key={path}
              value={seo}
              expanded
              onChange={(value) =>
                setDrafts((current) => ({ ...current, [path]: value }))
              }
            />
            <Button type="submit" disabled={!canSave}>
              {save.isPending ? "Saving…" : "Save page SEO"}
            </Button>
          </fieldset>
        </form>
      </CardContent>
    </Card>
  );
}
