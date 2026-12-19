# getthought

Personal site for paintings, drawings and interactive experiments. Built with Astro and Tailwind, deployed by Cloudflare Workers Builds on every push to `main`.

## Commands

| Command           | What it does                         |
| :---------------- | :----------------------------------- |
| `npm install`     | Install dependencies                 |
| `npm run dev`     | Dev server at `localhost:4321`       |
| `npm run build`   | Build the site to `./dist/`          |
| `npm run preview` | Preview the built site               |

Cloudflare runs `npm ci`, so commit `package-lock.json` whenever dependencies change.

## Adding a piece

Art lives in `src/content/art/`, experiments in `src/content/experiments/`, one Markdown file each. The file name becomes the URL (`painting-one.md` → `/art/painting-one`).

```md
---
title: Pink elephant in the jungle
caption: Acrylic on canvas, 2026
summary: One sentence used for previews.
image: ../../assets/art/pink-elephant.jpg   # leave out until the photo is ready
imageAlt: A pink elephant half hidden among dark green leaves
aspect: 1.25        # width / height of the piece
wall: 2             # position on the home wall; leave out to keep it off the wall
status: ready       # ready, in-progress, placeholder or coming-soon
---

The story behind the piece goes here.
```

Put photos in `src/assets/art/`. Astro resizes them into web-sized versions at build time.

## Writing

Posts live in `src/content/writing/`. A post with `draft: true` stays off the site.
