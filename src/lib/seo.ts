import type { Piece } from './pieces';

export const siteName = 'getthought';
export const siteDescription =
  'A playground for painting, design and code by Gabe Hough. Paint with thick wet paint, mix real pigments and find a pink elephant in the dark.';

/** Structured data links the pages to one site and one person through these ids. */
const siteId = (site: URL) => new URL('/#site', site).href;
const gabeId = (site: URL) => new URL('/about/#gabe', site).href;

export const personData = (site: URL) => ({
  '@type': 'Person',
  '@id': gabeId(site),
  name: 'Gabe Hough',
  url: new URL('/about/', site).href,
  jobTitle: 'Web designer and developer',
});

export const websiteData = (site: URL) => ({
  '@type': 'WebSite',
  '@id': siteId(site),
  name: siteName,
  url: new URL('/', site).href,
  description: siteDescription,
  inLanguage: 'en',
  creator: { '@id': gabeId(site) },
});

const appCategory = { game: 'GameApplication', design: 'DesignApplication' } as const;

/** A playable experiment is a free web app; anything in the art section is an artwork. */
export function pieceData({ collection, id, data }: Piece, site: URL, image: string) {
  const shared = {
    name: data.title,
    url: new URL(`/${collection}/${id}/`, site).href,
    description: data.summary,
    image,
    creator: personData(site),
    isPartOf: { '@id': siteId(site) },
  };
  if (collection === 'art') return { '@type': 'VisualArtwork', ...shared };
  if (!data.app) return undefined;
  return {
    '@type': 'WebApplication',
    ...shared,
    applicationCategory: appCategory[data.app],
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript and WebGL 2',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
  };
}
