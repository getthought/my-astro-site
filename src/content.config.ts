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

// Home art lessons, one Markdown file each in src/content/learn/<band>/<unit>/. The id is band/unit/lesson.
const learn = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/learn' }),
  schema: z.object({
    title: z.string(),
    // One sentence, shown under the title and in lists.
    summary: z.string(),
    // Position in its unit, lowest first.
    order: z.number(),
    // About how long it takes, in minutes. The portfolio form starts with this.
    minutes: z.number().int().positive(),
    // What the learner can do by the end, in one sentence.
    goal: z.string(),
    // The National Core Arts Standard the lesson works on.
    standard: z.object({ code: z.string(), text: z.string() }),
    // The tool that opens on the page.
    tool: z.enum(['paint-mixer']),
    // A palette from LESSON_PALETTES in src/scripts/paints.js to start the mixer with.
    palette: z.string().optional(),
    // Things to have ready away from the screen.
    materials: z.array(z.string()).default([]),
    // What to keep in the portfolio from this lesson, as a prompt for the form.
    keep: z.string(),
    // Tick the recipes saved in the unit's earlier lessons on the portfolio form, as a unit's last lesson does.
    gathers: z.boolean().default(false),
    draft: z.boolean().default(false),
  }),
});

export const collections = { art, experiments, writing, learn };
