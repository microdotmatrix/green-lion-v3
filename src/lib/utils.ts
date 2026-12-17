import { clsx, type ClassValue } from "clsx";
import { twMerge } from "fluid-tailwindcss/tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Canonical URL in the same form as the sitemap and the site's own links:
// no trailing slash (the home page stays "/"). A trailing-slash canonical made
// Google treat every sitemap URL as a duplicate ("Alternate page with proper
// canonical tag" in Search Console).
export function formatCanonicalURL(url: string | URL) {
  const u = new URL(url.toString());
  if (u.pathname.length > 1) u.pathname = u.pathname.replace(/\/+$/, "");
  return u.toString();
}
