import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { pageSeoSchema, type PageSeo } from "@/lib/seo/page-seo";

type Props = {
  value?: PageSeo | null;
  onChange: (seo: PageSeo) => void;
  expanded?: boolean;
};

export function PageSeoFields({ value, onChange, expanded = false }: Props) {
  const id = useId();
  const seo = value ?? {};
  const errors = pageSeoSchema.safeParse(seo).error?.issues;
  const errorFor = (key: keyof PageSeo) =>
    errors?.find((issue) => issue.path[0] === key)?.message;
  const bind = (key: Exclude<keyof PageSeo, "noindex">) => ({
    id: id + key,
    value: seo[key] ?? "",
    "aria-invalid": Boolean(errorFor(key)),
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => onChange({ ...seo, [key]: event.target.value }),
  });

  const fields = (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Leave fields empty to use the page and site defaults.
      </p>
      <div className="space-y-2">
        <Label htmlFor={id + "metaTitle"}>Meta title</Label>
        <Input
          {...bind("metaTitle")}
          maxLength={200}
          placeholder="Full title, including any brand name"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + "metaDescription"}>Meta description</Label>
        <Textarea {...bind("metaDescription")} rows={3} maxLength={2000} />
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + "ogImageUrl"}>OG image URL</Label>
        <Input
          {...bind("ogImageUrl")}
          maxLength={2000}
          placeholder="/image.jpg or https://…"
        />
        {errorFor("ogImageUrl") && (
          <p className="text-sm text-destructive">{errorFor("ogImageUrl")}</p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + "canonicalUrl"}>Canonical URL</Label>
        <Input
          {...bind("canonicalUrl")}
          maxLength={2000}
          placeholder="https://greenlioninnovations.com/…"
        />
        {errorFor("canonicalUrl") && (
          <p className="text-sm text-destructive">{errorFor("canonicalUrl")}</p>
        )}
      </div>
      <div className="flex items-start gap-3">
        <Switch
          id={id + "noindex"}
          checked={seo.noindex ?? false}
          onCheckedChange={(noindex) => onChange({ ...seo, noindex })}
        />
        <div className="space-y-1">
          <Label htmlFor={id + "noindex"}>Noindex</Label>
          <p className="text-xs text-muted-foreground">
            Ask search engines to skip this page and remove it from the sitemap.
          </p>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={id + "faq"}>Frequently asked questions</Label>
        <p className="text-xs text-muted-foreground" id={id + "help"}>
          Start each question with Q: and its answer on the next line with A:.
          These appear on the public page and in FAQPage structured data.
        </p>
        <Textarea
          {...bind("faq")}
          rows={5}
          maxLength={20000}
          aria-describedby={id + "help"}
          placeholder={
            "Q: Can I request a sample?\nA: Contact us with the product SKU."
          }
        />
        {errorFor("faq") && (
          <p className="text-sm text-destructive">{errorFor("faq")}</p>
        )}
      </div>
    </div>
  );

  if (expanded) return fields;

  return (
    <details className="rounded-lg border px-4">
      <summary className="cursor-pointer py-3 text-sm font-medium">
        Page SEO
        {errors && (
          <span className="ml-2 text-destructive">
            Check the highlighted fields
          </span>
        )}
      </summary>
      <div className="pb-4">{fields}</div>
    </details>
  );
}
