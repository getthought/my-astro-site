import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Shared fields for anything that hangs on the wall.
const framed = ({ image }: { image: () => z.ZodTypeAny }) =>
  z.object({
    title: z.string(),
    // Shown on the wall placard, e.g. "Acrylic on canvas, 2026".
    caption: z.string(),
    summary: z.string(),
    // Web-sized image in src/assets. Leave out until the photo is ready.
    image: image().optional(),
    imageAlt: z.string().optional(),
    // Colors for the stand-in painting shown until a real photo exists.
    palette: z.array(z.string()).min(2).default(['#3d5a4a', '#c9a46a']),
    // Width / height of the piece, used to size the frame.
    aspect: z.number().default(4 / 5),
    // Position on the home wall. Leave out to keep it off the wall.
    wall: z.number().optional(),
    status: z.enum(['ready', 'in-progress', 'placeholder', 'coming-soon']).default('placeholder'),
  });

const art = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/art' }),
  schema: framed,
});

const experiments = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/experiments' }),
  schema: framed,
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
