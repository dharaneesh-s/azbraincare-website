// Shared by the static checks: load every built page from a dist directory
// and pull tags and attributes out of its HTML.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** Every `index.html` under `dist`, as `{ route, html }` with route like `/about/`. */
export function loadPages(dist) {
  return walk(dist)
    .filter((file) => file.endsWith(`${sep}index.html`) || file === join(dist, 'index.html'))
    .map((file) => {
      const dir = relative(dist, file).split(sep).slice(0, -1).join('/');
      return { route: dir ? `/${dir}/` : '/', html: readFileSync(file, 'utf8') };
    });
}

/** `loadPages` plus the 404 page, which is a file at the root, not a route directory. */
export function loadPagesAnd404(dist) {
  const file = join(dist, '404.html');
  return [...loadPages(dist), ...(existsSync(file) ? [{ route: '/404.html', html: readFileSync(file, 'utf8') }] : [])];
}

export const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];

export const attr = (tag, name) =>
  tag
    .match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)')`, 'i'))
    ?.slice(1)
    .find((value) => value !== undefined);
