import type { APIRoute } from 'astro';
import { getPieces, getPosts } from '../lib/pieces';

// Every page worth finding. Sections join once they have something in them, as in the menu.
export const GET: APIRoute = async ({ site }) => {
  const [art, experiments, posts] = await Promise.all([getPieces('art'), getPieces('experiments'), getPosts()]);
  const paths = [
    '/',
    '/about/',
    '/experiments/',
    ...experiments.flatMap(({ id, data }) =>
      data.fullscreen ? [`/experiments/${id}/`, `/experiments/${id}/notes/`] : [`/experiments/${id}/`],
    ),
    '/experiments/paint-mixer/zorn-palette/',
    '/experiments/paint-mixer/van-gogh-palette/',
    ...(art.length > 0 ? ['/art/', ...art.map(({ id }) => `/art/${id}/`)] : []),
    ...(posts.length > 0 ? ['/writing/', ...posts.map(({ id }) => `/writing/${id}/`)] : []),
  ];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
