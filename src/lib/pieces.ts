import { getCollection, type CollectionEntry } from 'astro:content';

export type Piece = CollectionEntry<'art' | 'experiments'>;

const byOrder = (a: Piece, b: Piece) => a.data.order - b.data.order || a.id.localeCompare(b.id);

/** Everything in a section that is ready to be seen, in display order. */
export async function getPieces(section: 'art' | 'experiments'): Promise<Piece[]> {
  return (await getCollection(section, ({ data }) => !data.draft)).sort(byOrder);
}

/** Catalog numbers run in the order things were made. One without a number yet counts as the newest. */
const newestFirst = (a: Piece, b: Piece) => {
  const [yearA, countA] = (a.data.catalog ?? '9999.0').split('.').map(Number);
  const [yearB, countB] = (b.data.catalog ?? '9999.0').split('.').map(Number);
  return yearB - yearA || countB - countA || byOrder(a, b);
};

/** Art and experiments together, for the home page: newest first, then whatever isn't open yet. */
export async function getStream(): Promise<Piece[]> {
  return [...(await getPieces('art')), ...(await getPieces('experiments'))].sort(
    (a, b) => Number(a.data.status === 'coming-soon') - Number(b.data.status === 'coming-soon') || newestFirst(a, b),
  );
}

export const getPosts = async () =>
  (await getCollection('writing', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

export const statusLabel = { ready: null, 'in-progress': 'In progress', 'coming-soon': 'Coming soon' } as const;
