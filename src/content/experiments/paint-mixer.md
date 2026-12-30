---
title: Paint mixer
caption: Color tool, 2026
summary: Load a palette knife, mix paint on a board and match the colors in famous paintings. It keeps every recipe in parts, so you can make the color again.
image: ../../assets/pieces/paint-mixer.jpg
imageAlt: Six swirls of half-mixed paint on gray, from blue and yellow turning green to red and white turning pink
order: 2
catalog: "2026.3"
colors: ["#4c4fa7", "#4cb66a", "#a6bc67", "#ffe558", "#ef702c", "#e45f62", "#721c37"]
demo: paint-mixer
app: design
searchTitle: "Paint mixer: a color matching game with realistic paint"
---

## The idea

You learn to mix paint by mixing paint. Color charts tell you the answer, so this gives you a knife, some paints and a board instead. Each click loads one part. What you get depends on what you put down, and the recipe is worked out from the paint itself.

## Things to try

- **Match a painting.** Open Color games and pick one of 15 paintings by Van Gogh, Monet, Zorn, Rembrandt or Leonardo. You get that painter's paints and five colors from the picture. It starts in gray, and each color you match comes back.
- **Use less paint.** Each color can earn three stars, and the fewest parts win. A hint costs one.
- **Earn a title.** Stars take you from Apprentice to Old Master, and a painting with all 15 is a Masterpiece. Each title comes with a picture to share.
- **The daily color.** One color a day, the same for everyone, with a result you can share. Pick a nickname to join the day’s leaderboard. Players marked House are made up, to give you someone to beat.
- **Match the elephant.** Choose Match a color, pick a pink from the painting, and see how close you can get. Your own photos work too.
- **Two greens.** Mix lemon yellow with cerulean, then cadmium yellow with ultramarine. One is bright and the other is olive.
- **Four paints only.** Switch to Anders Zorn's palette. It has no blue, so see what ivory black does with white and yellow ochre. There are [recipes to start from](/experiments/paint-mixer/zorn-palette/).
- **A red that fades.** Van Gogh mixed violets with a red that light destroyed, so some of them are blue today. [Try his palette](/experiments/paint-mixer/van-gogh-palette/) with that red and without it.
- **Eight painters.** There are guides to the paints, brushes and surfaces of [Leonardo](/experiments/paint-mixer/leonardo-palette/), [Rembrandt](/experiments/paint-mixer/rembrandt-palette/), [Monet](/experiments/paint-mixer/monet-palette/), [Picasso](/experiments/paint-mixer/picasso-palette/), [Dalí](/experiments/paint-mixer/dali-palette/) and [Pollock](/experiments/paint-mixer/pollock-palette/) as well as Zorn and Van Gogh, with recipes from each.
- **A black of your own.** Mix ultramarine and burnt umber, then open Tints to see which way it leans.
- **Forget to wipe.** The knife carries a little of the last mix into the next one, as a real one does. The rag is in the corner.
- **Your own palette.** Choose Pick your own paints in the palette menu and take any 2 to 10 of the 40. Your browser remembers them.

## How it works

- **Pigment, not light.** Averaging screen colors turns blue and yellow gray. Here each paint absorbs and scatters light across the spectrum, using the Kubelka-Munk model from [spectral.js](https://github.com/rvanwijnen/spectral.js) by Ronald van Wijnen.
- **Paint that is never lost.** Every speck on the board remembers how much of each paint is in it. The knife only moves paint around, so the parts still add up after you've mixed.
- **Light on ridges.** The graphics card works out how light falls across the thickness of the paint, which gives you the glints and shadows.
- **Matching by eye.** The score compares colors in OKLab, a color space built around how different two colors look. A hint tries one more part of each paint and names the one that helps most.
- **Colors that can be matched.** Every color in the games was sampled from a photo of the painting, then checked against that painter's palette. The recipe behind the three stars is the shortest one a search found. It isn't how the painter mixed it.
- **Undertones.** Scraped thin uses the same pigment model for a film of paint with a white card showing through.
- **Painters' palettes.** [Zorn's four](https://www.naturalpigments.com/artist-materials/zorn-palette-four-colors), [Vermeer's](https://www.nationalgallery.org.uk/research/the-meaning-of-making/vermeer-and-technique/vermeers-palette) and [Rembrandt's](https://www.naturalpigments.com/artist-materials/rembrandt-van-rijn-color-palette) paints, and those found in one of [Monet's late Water Lilies](https://www.nationalgallery.org.uk/research/research-resources/technical-bulletin/monets-palette-in-the-twentieth-century-water-lilies-and-irises). [Van Gogh's](https://vangoghletters.org/vg/letters/let593/letter.html) come from an order he sent from Arles and [a study of one painting](https://doi.org/10.1186/s40494-018-0181-6). The [Leonardo](https://www.nationalgallery.org.uk/upload/pdf/keith_roy_morrison_schade2011.pdf), [Dalí](https://www.mdpi.com/2571-9408/9/2/85) and [Pollock](https://link.springer.com/10.1186/s40494-016-0105-2) palettes each come from tests on one painting, and [Picasso's](https://link.springer.com/10.1186/s40494-017-0126-5) from [two](https://www.moma.org/research/conservation/demoiselles/analysis_1.html). Each is a selection, not everything they owned.
- **A leaderboard without accounts.** After your first match a cookie remembers you, so your stars are there next time. You can save them with Face ID, a fingerprint or your screen lock to carry on in another browser. The server mixes your paint again to check that it matches, and keeps your nickname, scores and stars.
- **Yours to keep.** Recipes and pictures stay in your browser. Share makes a link that lays out the same paints for someone else, and Paint with it takes a color to the [wet paint](/experiments/wet-paint/) toy.

These are screen versions of real paints, so treat a recipe as a starting point. Tubes vary by brand.
