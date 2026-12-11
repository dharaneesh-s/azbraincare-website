// The site is served from "/" in production and from a sub-path on preview
// hosts (SITE_BASE, see astro.config.mjs). Every internal href goes through
// withBase so both work. Canonical URLs and JSON-LD do not: they always
// point at the production origin.
const base = import.meta.env.BASE_URL.replace(/\/+$/, '');

export function withBase(path: string): string {
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
