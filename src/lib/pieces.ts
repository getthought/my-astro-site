import { getCollection, type CollectionEntry } from 'astro:content';

export type Piece = CollectionEntry<'art' | 'experiments'>;

const byOrder = (a: Piece, b: Piece) => a.data.order - b.data.order || a.id.localeCompare(b.id);

/** Everything in a section that is ready to be seen, in display order. */
export async function getPieces(section: 'art' | 'experiments'): Promise<Piece[]> {
  return (await getCollection(section, ({ data }) => !data.draft)).sort(byOrder);
}

/** Art and experiments together, for the home page. */
export async function getStream(): Promise<Piece[]> {
  return [...(await getPieces('art')), ...(await getPieces('experiments'))].sort(byOrder);
}

export const getPosts = async () =>
  (await getCollection('writing', ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf(),
  );

export const statusLabel = { ready: null, 'in-progress': 'In progress', 'coming-soon': 'Coming soon' } as const;
