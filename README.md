# Ilir Residence · Durrës, Albania

A 360° interpretation of Arkvizion’s two-bedroom apartment design with five connected viewpoints, an interactive furnished plan and the original architectural renderings.

The panoramas in `assets/views` are AI reconstructions from perspective renders. Details, room proportions and the exterior view may differ from the project. The gallery and plan in `assets/originals` reproduce the design renders from *Projekti ilir Final*. Credit for the original design and renders belongs to Arkvizion.

## Explore

- Drag or use the arrow keys to look around. Scroll, pinch or use + and − to zoom.
- Jump to a room using a marker, a thumbnail, the plan or the number keys 1–5.
- Select the 360° dial to start or pause rotation. Press Home to reset the view.
- In the gallery, use the arrows to view the original renders. Press Escape to close.

## Run

Serve this directory with any static server, for example `python3 -m http.server 3000`. There is no build step. For GitHub Pages, publish the root of the main branch.

The viewer uses Canvas 2D with a panoramic projection and bounded vertical tilt. Room positions and markers are configured in `tour.js`. Each marker uses fractional coordinates in the corresponding panorama. All assets are served locally. DM Sans and Cormorant Garamond are distributed under the SIL Open Font License, included in `assets/fonts`.
