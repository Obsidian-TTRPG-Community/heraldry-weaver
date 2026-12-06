# Changelog

All notable changes to Heraldry Weaver are documented here.
This project follows [Semantic Versioning](https://semver.org/).

## [1.8.0] - 2026-12-06

### Added

- **Custom divisions** ([#7](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/7)).
  A new `divisions/` asset folder takes divisions of the field drawn with any
  line — nebuly, embattled, dovetailed — and paints them in the field's two
  tinctures.
  - **Shape order decides the tinctures, not colour**, because common sources
    draw both halves in the same colour. If the first filled shape covers the
    whole drawing (a filled escutcheon) it is the ground, **Tincture 1**; every
    filled shape after it is **Tincture 2**. Without such a ground, each filled
    shape is Tincture 2 on a Tincture 1 field. Outlines and text are ignored.
  - The ground (or the page, without one) is stretched onto the field box, so
    the division's edges meet the shield's. Edges that follow the source
    escutcheon's outline are extended past it, so a division drawn on a
    differently shaped shield still fills ours to the edge.
  - The "Device" SVGs from [heraldicart.org](https://heraldicart.org/), mono
    or grey, work as they are.
  - Imported divisions appear in the builder's **Division** list, blazon as
    "*name* azure and or" (name the file "Per bend nebuly" and it reads that
    way), can be counterchanged, and join random rolls when *Include custom
    content in rolls* is on.
  - README: a `divisions/` row in the asset tables and a tip on preparing them.

## [1.7.0] - 2026-12-06

### Added

- **Colour controls for imported variation tiles**
  ([#8](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/8)).
  Imported tiles always drew their own colours, so the builder's Tincture 1
  and 2 rows did nothing for them. Tiles now get the **Original colours**
  switch that imported field images and charges already have:
  - **On** (the default, so existing arms look the same): the tile keeps its
    own colours, and the **Recolour** row changes any single one, with a
    tincture swatch, the colour picker or a hex code.
  - **Off**: the tile is painted in the field's two tinctures, however many
    colours it has. Its colours split into a darker and a lighter group; the
    group holding the first colour drawn (usually the tile's background)
    takes Tincture 1, the other Tincture 2, and Tincture 1 also fills behind
    the tile so transparent gaps show it.
  - In tincture mode the tile blazons like a built-in variation ("Maily azure
    and or"), and charges and ordinaries on it can be counterchanged.
  - The Tincture 1 / 2 rows now appear for an imported tile only in tincture
    mode. Picking a new tile starts it in its own colours.

### Changed

- Development dependency `obsidian` (type definitions) updated to 1.16,
  clearing a Dependabot advisory in `moment`. The plugin never bundled
  `moment`, so installed copies were not affected.

## [1.6.1] - 2026-12-06

### Fixed

- **Imported art no longer restyles other imported art**
  ([#9](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/9)).
  A coat of arms is inline SVG, and inline SVG shares one page: ids are
  global and a `<style>` block styles everything on it. Illustrator names its
  colour classes `.cls-1`, `.cls-2`… in every export, and Inkscape reuses ids
  such as `linearGradient1`, so a custom charge on a custom variation tile was
  repainted by the tile's CSS (or the other way round) and almost vanished.
  Every imported charge, ordinary, field, variation and fur is now made
  self-contained when it loads:
  - CSS from `<style>` rules and `style="…"` attributes is resolved onto each
    shape as plain attributes;
  - every id gets a prefix unique to its asset, and every reference follows;
  - CSS that can't be resolved is kept but only applies inside its own asset.

### Changed

- **Colours set in CSS or `style="…"` now count.** Inkscape writes colours as
  `style="fill:…"` by default, and Illustrator as CSS classes. Those colours
  were invisible to recolouring, so such a charge stayed in its own colours
  with recolouring on, showed an empty Recolour row, and couldn't be
  counterchanged. All three now work, so **existing arms using such art may
  change appearance**: a charge that was showing its original colours now
  takes its tincture. Turn on *Original colours* for that charge to get the
  old look back.

## [1.6.0] - 2026-11-07

### Added

- **Offset sliders for charges, and a vertical offset for imported
  ordinaries** ([#6](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/6)).
  Each charge card gains **Offset X / Offset Y**, nudging the whole group from
  its position anchor by up to half the field box either way — so imported art
  that isn't drawn centred on its page can be lined up by eye. Imported
  ordinaries' *Centre offset* becomes **Offset X** and gains **Offset Y**.
  Offsets work on flags (as a share of the flag) and with counterchanging (the
  mask moves with the charge). Stored as `offsetX` / `offsetY` on the charge
  group; zero renders exactly as before.
- **Custom colours** ([#6](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/6)).
  Every tincture row — field, ordinary, charge, image-field background and the
  per-colour *Map to* row — ends in a colour-wheel swatch that opens the system
  colour picker, previewing live as you drag, plus a **hex box** for typing or
  pasting an exact code (`#3A7BD5`, `3a7bd5` or `#37d`; the Windows picker only
  takes RGB). Picked colours stay as swatches for the session. A custom colour is stored as its `#rrggbb` in place of a
  tincture name, blazoned by its hex, and classed metal or colour by lightness
  for the rule-of-tincture hint. Random rolls still use only the heraldic
  tinctures.

### Changed

- The builder's size ranges are no longer held to the random generator's
  limits: charge size now runs 20–300% (was 30–180%), image-field size
  0.25–3× (was 0.5–2.5×) and imported-ordinary size 0.2–3× (was 0.3–2.5×).

## [1.5.2] - 2026-10-10

### Fixed

- **Imported shields, ordinaries, fields and other custom art no longer land
  offset or shrunken** ([#5](https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/issues/5)).
  The importer read path coordinates as written and ignored the file's
  transforms, so art saved by Inkscape — which puts a `translate` (and, for mm
  pages, often a `scale`) on the layer group — was placed by its pre-transform
  coordinates. A new geometry module parses the full path grammar (relative
  commands, H/V, S/T shorthands, arcs) and applies every nested transform:
  - **Shields** are flattened to one absolute outline and fitted by the
    outline's own bounds, so page padding no longer shrinks them. Rects,
    circles and ellipses now count as outlines (a roundel drawn as a circle
    imports).
  - **Ordinaries** are cropped to their true ink bounds; previously relative
    path data produced a wrong crop box.
  - **Charges, fields, variations and furs** honour a non-zero viewBox origin
    instead of shifting the art by it.
  - The viewBox is read in either quote style, and a file without one falls
    back to its width/height converted to px (mm, cm, in, pt, pc).

### Documentation

- README: new *Preparing your artwork* section explaining the field box (160 ×
  198, about 4 : 5) and how each asset folder is fitted to it — what the page
  size means for charges, fields, variations and furs, and why it is ignored
  for shields and ordinaries.

## [1.5.1] - 2026-08-01

### Fixed

- The **Counterchanged** toggle overflowed its button and overlapped the row
  label (and the position grid beneath it). `hw-toggle` is a fixed 34x28 icon
  button, so the word never fit; the toggle now shows a half-filled square
  (U+25E7) — a literal picture of a per-pale counterchange — matching the
  Mirror row's icon toggles. The row label still reads "Counterchanged".

## [1.5.0] - 2026-08-01

### Added

- **Counterchanged charges and ordinaries.** On a divided or varied field, a
  charge or ordinary can be blazoned *counterchanged*: it takes the field's two
  tinctures in reverse, so each part of it shows the opposite of the region it
  lies on. Rendered by painting the swapped field through the element's own
  silhouette, so it works uniformly across every division and variation, keeps
  fur patterns aligned, and needs no per-division geometry. The **Build** panel
  grows a *Counterchanged* toggle (shown only when the field has two distinct
  region tinctures), the blazon reads "... counterchanged", and counterchanged
  elements are exempt from the rule-of-tincture hint. Fields that cannot be
  counterchanged — plain fields, imported field art, imported tiling variations
  — ignore the flag and fall back to the element's own tincture.

## [1.4.1] - 2026-06-07

### Fixed

- Plugin-review compliance. Declared `minAppVersion` 1.7.2 (matches the
  `revealLeaf` Promise API in use) and replaced direct `style` assignments with
  `setCssStyles`, clearing both reviewer errors. Also: `TextEncoder`-based
  base64 instead of deprecated `escape`/`unescape`; `activeDocument` for
  popout-window compatibility; command ids/names no longer repeat the plugin
  id/name; fire-and-forget promises marked with `void`; and a few `any`-typed
  accesses tightened. `versions.json` is no longer attached as a release asset
  (Obsidian reads it from the repository).

## [1.4.0] - 2026-06-06

### Added

- **Flags.** A **Format** toggle (Shield / Flag) renders the same arms on a flag
  instead of a shield, with a full roster of shapes: **flag** (3:2), **square
  banner**, **vertical banner**, **swallowtail**, **double swallowtail**,
  **burgee**, **pennon**, **tapered pennon**, **streamer**, **gonfalon** (three
  tails), **gonfalon swallowtail**, **pointed**, **rounded**, and **ragged**
  banners. The field and ordinary scale into the flag outline (full-width fess,
  corner-to-corner saltire); charges are placed undistorted. Shields unchanged.

## [1.3.0] - 2026-06-03

### Added

- **Charge rotation** — each charge group has a **rotation** slider (±180°),
  spinning charges about their own centre. Combines with scale and horizontal/
  vertical mirroring; positions and arrangement are preserved. Random rolls keep
  charges upright. Round-trips through saved arms and config strings.

## [1.2.0] - 2026-06-01

A large update centred on **bringing your own artwork in**. Heraldry Weaver now
imports external vector art for every part of a shield, not just charges, and
gives you fine colour and placement control over it. Fully backward compatible:
existing saved arms and config strings are unchanged, and default random rolls
are byte-for-byte identical to 1.1.0.

### Added

- **Custom asset imports for five element types.** A single **asset folder**
  with reserved type-subfolders, each importing `.svg` or `.wmf` files:
  - `charges/` — individual charges
  - `ordinaries/` — fesses, bends, chevrons, saltires…
  - `shields/` — escutcheon outlines
  - `fields/` — background images / full field art
  - `variations/` — tiling field patterns
  - `furs/` — semé / fur sheets used as recolourable tinctures

  Nested folders within any of these become **categories** in the relevant
  picker. A **Create subfolders** button in settings scaffolds them all.
- **WMF (Windows Metafile) import** — the vector format sold by commercial
  heraldic art sites such as [heraldryclipart.com](https://www.heraldryclipart.com/).
  Parses filled polygons/paths, brush colours, and fill rules; normalises to a
  tight, origin-aligned viewBox.
- **Custom furs** — imported semé/diaper sheets register as tinctures usable on
  **fields and divisions**, rendered by cover-fill, and **recolourable** to any
  tincture from the fur editor's new *Imported furs* section.
- **Per-charge and per-ordinary colour control** — an *Original colours* toggle
  plus a per-colour **remap** palette, so an imported emblem can keep its own
  colours, be remapped colour-by-colour, or flattened to a silhouette tincture.
- **Image-field colour & placement controls** — image fields gain a
  **background tincture** (fills transparent areas of the art), the same
  *Original colours* / per-colour remap editor, and **size + X/Y offset**
  sliders to fit art whose shape doesn't match the shield.
- **Ordinary placement controls** — a **size** slider and a **centre-offset**
  slider, plus automatic **ink-cropping** so imported ordinaries centre on the
  artwork itself (not on any padding in the source canvas) and span the field
  at 1×.
- **Include custom content in rolls** — an opt-in setting that lets the Roll
  generator draw from all your imported assets (charges, ordinaries, shields,
  fields, variations, furs). Off by default so rolls stay reproducible.
- **Documentation** — a *Compatible art packs* note in settings and an expanded
  README explaining heraldryclipart.com support, that no third-party artwork
  ships with the plugin, and exactly where to drop files.

### Changed

- The *Custom charges* settings section is now **Custom assets**; the reload
  command is **Reload custom assets** and covers every imported type.
- README's import section rewritten from "Custom charges" to **"Custom assets
  (import)"** with a per-folder reference table.

### Notes

- No third-party artwork ships with the plugin; imports are SVG/WMF you supply
  or purchase. EPS is not supported (those packs include a WMF twin).
- The renderer remains dependency-light — no `sharp`/`jsdom` in the bundle.

## [1.1.0] - 2026-05-30

- Custom (recoloured) furs via the fur editor; the eight standard furs as
  tinctures on fields and divisions.

## [1.0.0]

- Initial release: procedural and hand-built coats of arms, a saved-arms
  library, block and inline embedding, SVG/PNG export, a public API, custom
  name sources, and a bundled fantasy charge pack.

[1.8.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.8.0
[1.7.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.7.0
[1.6.1]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.6.1
[1.6.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.6.0
[1.5.2]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.5.2
[1.5.1]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.5.1
[1.5.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.5.0
[1.4.1]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.4.1
[1.4.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.4.0
[1.3.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.3.0
[1.2.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.2.0
[1.1.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.1.0
[1.0.0]: https://github.com/Obsidian-TTRPG-Community/heraldry-weaver/releases/tag/1.0.0
