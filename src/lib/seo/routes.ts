// Only public routes without an entity editor belong here.
export const staticPages = {
  "/": "Home",
  "/about": "About",
  "/products": "Products",
  "/catalog": "Catalog",
  "/services": "Services",
  "/blog": "Blog",
  "/contact": "Contact",
  "/quote": "Request a quote",
} as const;

export function isStaticPage(path: string): path is keyof typeof staticPages {
  return Object.hasOwn(staticPages, path);
}
