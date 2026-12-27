# getthought

A creative playground for design and development experiments, with drawing and painting at its heart. Built with Astro and Tailwind, deployed by Cloudflare Workers Builds on every push to `main`.

## Commands

| Command           | What it does                         |
| :---------------- | :----------------------------------- |
| `npm install`     | Install dependencies                 |
| `npm run dev`     | Dev server at `localhost:4321`       |
| `npm run build`   | Build the site to `./dist/`          |
| `npm run preview` | Preview the built site               |

Cloudflare runs `npm ci`, so commit `package-lock.json` whenever dependencies change.

## Adding a piece

Paintings and drawings live in `src/content/art/`, experiments in `src/content/experiments/`, one Markdown file each. The file name becomes the URL (`river.md` → `/art/river/`). They all share the home page stream.

```md
---
title: Pink elephant in the jungle
caption: Acrylic on canvas, 2026
summary: One sentence shown under the title.
image: ../../assets/pieces/pink-elephant.jpg
imageAlt: A pink elephant half hidden among dark green leaves
order: 2            # position in the stream, lowest first
status: ready       # ready, in-progress or coming-soon
draft: false        # true keeps it off the site
searchTitle:        # optional, a fuller title for search results and share previews
app: game           # playable experiments only: game or design
---

The story behind the piece goes here.
```

Put pictures in `src/assets/pieces/`. Astro resizes them into web-sized versions at build time. "Drawing and painting" and "Writing" join the menu once they have something published.

## The paint toy

`src/scripts/wet-paint.js` holds the simulation, with the values worth tuning at the top. `src/components/paint/WetPaint.astro` is the markup and fills whatever box it sits in.

## Writing

Posts live in `src/content/writing/`. A post with `draft: true` stays off the site.
