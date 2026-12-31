---
title: Wet paint
caption: Paint simulation, 2026
summary: Thick paint for the browser. It holds bristle marks, mixes where wet colors meet, and drips if you let it.
image: ../../assets/pieces/wet-paint.jpg
imageAlt: Overlapping strokes of blue, yellow and orange paint, mixing to brown and green where they cross
order: 1
catalog: "2026.1"
colors: ["#2057c5", "#f2cd1d", "#e65f2e", "#ed90b7", "#d48b79"]
demo: wet-paint
app: design
searchTitle: "Wet paint: a free, realistic online painting simulator"
---

## The idea

Most drawing tools on the web lay down flat color. This one behaves more like a loaded brush: strokes have ridges, the brush runs dry, and what you paint next depends on what is still wet.

## How it works

- **Two layers.** One holds wet paint and one holds dry. Wet paint sags, creeps and slowly moves into the dry layer.
- **Real mixing.** Colors combine by how pigments absorb and scatter light, using the Kubelka-Munk model from the paint industry. That's why blue and yellow make green instead of gray.
- **A dirty brush.** Each bristle picks up a little of the wet paint it crosses, drags it along, and gradually runs clean again.
- **Drawings to color in.** Pick a simple animal or something more involved, like a koi pond, a canal or a vase of flowers, and its outline is printed on the paper. One coat of paint lets the line show through, and thick paint covers it. You can hide the lines at any point.
- **A colored canvas.** Many painters tone the canvas before they start, so there is no bare white to fight and the color ties the picture together. Pick from eight, from linen to charcoal, and change it whenever you like. It shows wherever the paint is thin. On charcoal, a drawing's lines turn to chalk.
- **A painter's setup.** Press Artists, or come in from the page about [Van Gogh](/experiments/paint-mixer/van-gogh-palette/), [Monet](/experiments/paint-mixer/monet-palette/), [Zorn](/experiments/paint-mixer/zorn-palette/), [Rembrandt](/experiments/paint-mixer/rembrandt-palette/) or [Leonardo da Vinci](/experiments/paint-mixer/leonardo-palette/), and the painter's things are laid out: their paints, a few brushes loaded with thick or thin paint, a canvas or panel prepared the way they liked it, and outlines of three of their paintings. Many of the thin lines follow the direction of the painter's own brushstrokes, measured from a photograph. Colors you saved earlier stay out of the way. Regular paints swaps in the usual colors and leaves the painting as it is, and the same button swaps back.
- **Your own photo.** It becomes a light sketch to paint over, and its main colors join the paint box. The lines follow edges in lightness and color, after fine texture has been smoothed away. This happens in your browser and the photo is never uploaded.
- **A selfie.** The camera view opens on the page, counts down from three and sketches what it sees, with finer lines in the middle, where your face is. The picture stays on your device.
- **A closer look.** Zoom in up to four times to work on a small part. Two fingers pinch and move the painting, a trackpad pinches and scrolls, and with a mouse you hold the space bar and drag. There are buttons too, and a small map to drag around on. The brush stays the same size on screen, so the closer you are, the finer it paints.
- **Dry.** One button dries everything at once, so the next color sits on top instead of mixing in.
- **Something to keep.** Finish shows the painting on its own, ready to share, save or print. The site's logo is stamped in the corner, and one button leaves it off. On a phone it goes to any app you have. On a computer the picture is copied, ready to paste into a post. That picture is made in your browser and only leaves it when you share it.
- **Twelve brushes and a palette knife.** Flat, filbert, fan, rigger, mop, ink brush and more, the same ones as in the [brush explorer](/experiments/brush-explorer/). Each comes in eight sizes, down to one fine enough for the corners of a drawing. The ink brush and the dagger swell when you slow down, or press harder with a pen.
- **Turning a flat brush.** A flat brush draws broad one way and thin the other. Hold it at an angle you set on the dial, turn it as you paint, or lean a pen. Reset, in the corner of the brush panel, puts the brush back to how it started.
- **Five thicknesses of paint.** A wash is watery, runs and lets what is under it show. Impasto stands up in stiff ridges and stays where you leave it. Paint keeps its thickness once it is down, so a thick stroke holds still while a thin one drips beside it. You'll find them with the brushes.
- **A palette knife.** No bristles, just a blade: it lays smooth, thick slabs with a ridge at each side, scrapes wet paint along and breaks up as it empties.
- **Held by the handle, if you like.** The paint lands at the tip, clear of your finger, and the edge that touches the paper is outlined at its true size and angle. Near the edges of the paper the brush swings round, so the corners are still in reach.
- **An artist's palette.** Eighteen paints cover the usual basics, from titanium white and yellow ochre to burnt umber and ivory black.
- **A small mixing board.** Press Mix a color and it slides up from the paint box. Each press on a paint adds one part, dragging the knife mixes them, and Add to palette keeps the result with your paints and puts it on your brush. A color you mixed earlier can go into the next one.
- **Your own colors.** Every mix shows up as a square in the paint box, whether it was made here or saved in the full [paint mixer](/experiments/paint-mixer/).
- **Tints.** Press the color you're using again, or hold any color, and five tints slide up from it, each with more white than the last. The one you pick joins your paints. They're worked out with the mixer's pigment math, because white cools and dulls a real paint in ways that fading a screen color doesn't.
- **A painting that waits for you.** Go off to the full mixer, or reload, and your painting is still here when you come back. It is kept in your browser, for that tab only.
- **Saved for another day.** Press Save to keep a painting, up to six of them, and carry on whenever you like. The paint comes back as wet as you left it. It goes with the same player as your stars in the paint mixer, so Face ID, a fingerprint or a screen lock opens it on your other devices. A painting from a bigger or smaller screen keeps its shape.

The painting runs on the graphics card with WebGL 2 and no libraries.
