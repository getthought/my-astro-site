import type { APIRoute } from 'astro';
import { PAINTERS } from '../lib/painters';
import { BANDS, bandPath, getUnits, lessonPath, unitPath } from '../lib/learn';
import { getPieces, getPosts } from '../lib/pieces';

// Every page worth finding. Sections join once they have something in them, as in the menu,
// and experiments once there is something to try.
export const GET: APIRoute = async ({ site }) => {
  const [art, experiments, posts, units] = await Promise.all([getPieces('art'), getPieces('experiments'), getPosts(), getUnits()]);
  // Lessons, their units, and the grade bands that have a unit ready. The portfolio is private to each browser.
  const ready = units.filter((unit) => unit.lessons.length > 0);
  const learn = [
    '/learn/',
    ...BANDS.filter(({ id }) => ready.some((unit) => unit.band === id)).map(({ id }) => bandPath(id)),
    ...ready.flatMap((unit) => [unitPath(unit.band, unit.id), ...unit.lessons.map(lessonPath)]),
  ];
  const paths = [
    '/',
    '/about/',
    '/privacy/',
    '/experiments/',
    ...experiments.filter(({ data }) => data.status !== 'coming-soon').flatMap(({ id, data }) =>
      data.fullscreen ? [`/experiments/${id}/`, `/experiments/${id}/notes/`] : [`/experiments/${id}/`],
    ),
    ...PAINTERS.map(({ path }) => path),
    ...learn,
    ...(art.length > 0 ? ['/art/', ...art.map(({ id }) => `/art/${id}/`)] : []),
    ...(posts.length > 0 ? ['/writing/', ...posts.map(({ id }) => `/writing/${id}/`)] : []),
  ];
  const urls = paths.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`).join('\n');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml' } },
  );
};
