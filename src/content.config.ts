import { defineCollection, type SchemaContext } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Shared by paintings, drawings and experiments, so they can sit in one stream.
const piece = ({ image }: SchemaContext) =>
  z.object({
    title: z.string(),
    // Shown under the title, e.g. "Acrylic on canvas, 2026".
    caption: z.string(),
    summary: z.string(),
    image: image(),
    imageAlt: z.string(),
    status: z.enum(['ready', 'in-progress', 'coming-soon']).default('ready'),
    // Position on its section's page, lowest first.
    order: z.number().default(50),
    // Catalog number on its home page folder: the year, then its place in the order things were made.
    // The home page shows the highest first.
    catalog: z.string().regex(/^\d{4}\.\d+$/).optional(),
    // Main colors of the picture, for the color strip in its home page folder.
    colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/i)).default([]),
    // Name of a playable demo to run at the top of the page.
    demo: z.enum(['wet-paint', 'paint-mixer', 'brush-explorer']).optional(),
    // Has its own full-screen page in src/pages, with these notes at /notes underneath it.
    fullscreen: z.boolean().default(false),
    // What a playable experiment is, for search engines.
    app: z.enum(['game', 'design']).optional(),
    // A fuller title for search results and share previews. The page itself shows `title`.
    searchTitle: z.string().optional(),
    draft: z.boolean().default(false),
  });

const art = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/art' }),
  schema: piece,
});

const experiments = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/experiments' }),
  schema: piece,
});

const writing = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/writing' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { art, experiments, writing };
