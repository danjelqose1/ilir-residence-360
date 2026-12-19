# Ilir Residence · Durrës, Albania

[360° tour](https://danjelqose1.github.io/ilir-residence-360/) · [Free walk](https://danjelqose1.github.io/ilir-residence-360/?walk=1) · [Evening terrace](https://danjelqose1.github.io/ilir-residence-360/#terrace-night)

A virtual visit to Arkvizion’s two-bedroom apartment design from *Projekti ilir Final*. The 12 panoramic viewpoints and the walkable 3D model use the same geometry. The gallery contains 17 original architectural renders. The map uses the furnished overhead render from the project.

The model is an interpretation based on the drawings and perspective views. The building has not been measured on site. Furniture, lighting, bathroom finishes, room heights and the surroundings are illustrative. The backdrop is not a verified view from the property.

## Explore

| Action | Controls |
| --- | --- |
| Look around | Drag the image, use the arrow keys or enable Motion on a supported phone |
| Zoom | Scroll, pinch or press + and − |
| Visit another room | Choose a thumbnail, tap a white arrow or press 1–8 |
| Free walk | Use WASD, click a clear patch of floor or use the phone joystick |
| See the plan | Press M or select Floor plan. In Free walk, tap a clear area to reposition |
| Change lighting | Use the sun and moon or press L |
| Preview materials | Select a plus icon or the swatch button |
| Hide or show hotspots | Press H or select the eye |
| Return to the starting view | Press Home |

Motion uses device orientation on HTTPS after permission. Stay in place while using it. It does not access the camera, track footsteps or record location. The optional wave sounds are synthesized in the browser. Appearance choices last for the current visit.

## Development

Run `python3 -m http.server 3000` from the root and open [localhost](http://localhost:3000/). GitHub Pages serves the root of the `gh-pages` branch. All runtime assets are bundled locally. The site needs no build step.

- `studio/app.js` controls the UI, navigation, device orientation and optional audio.
- `studio/plan.js` holds viewpoint positions, links, room boundaries and walking paths.
- `studio/world.js` renders the panoramas, precomputed lighting, shadows and textured geometry using WebGL 2. The 3D data loads on demand for Free walk.
- `studio/views` contains the 5120 × 2560 day and evening panoramas. `studio/small` contains smaller environment maps, masks and thumbnails.
- `studio/architecture.bin` stores the compressed mesh and both light fields. `studio/layout.json` describes obstacles, surfaces and mesh sections.
- `node tests/routes.mjs` checks walking routes between all pairs of viewpoints.

The [earlier tour](https://danjelqose1.github.io/ilir-residence-360/classic.html) remains available as a Canvas 2D fallback. It uses AI-reconstructed panoramas and does not include free walking.

## Credits

Design and original perspectives by Arkvizion. The interface adapts the navigation and styling of [Residence 202](https://github.com/danjelqose1/residence-202). Material maps and the coastal background come from that project. See [material attribution](studio/credits/materials.txt), [Three.js](studio/credits/three.txt), [Newsreader](studio/credits/newsreader.txt) and [Manrope](studio/credits/manrope.txt). The earlier version includes DM Sans and Cormorant Garamond with their licenses in `assets/fonts`.
