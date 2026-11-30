# Credits

Every third-party asset used on the site is listed here and on the site's credits page
(`AGENTS.md` §2.7). Original illustrations are drawn in code for this project.

## Photos

None yet. The hero slideshow shows code-drawn stand-ins (see below). Free-licence stock only
(Unsplash or Pexels), self-hosted. Record the photographer, the source URL and the licence for each
one, here and in `src/ui/content/hero-slides.ts`.

## Map data

- **Island outline:** a hand-simplified placeholder drawn for this project
  (`src/ui/map/island.ts`). Before launch it will be replaced by a simplified Natural Earth outline
  (public domain); record the dataset, version and URL here when it is.
- **Road corridors and place positions:** a coarse sketch drawn for this project
  (`src/ui/map/roads.ts`; the places offered are listed in `places.config.ts`). Approximate town
  coordinates and rough corridor paces, used only to draw the rough shape of a trip. The A4, A7 and
  A16 corridors and their towns were checked against Wikipedia's road and town articles
  (2026-11-30).

## Phone data

- **International calling codes and national prefixes** (`src/ui/content/calling-codes.ts`):
  generated from the metadata of Google's [libphonenumber](https://github.com/google/libphonenumber),
  release v9.0.43, `resources/PhoneNumberMetadata.xml`, under the Apache License 2.0, by
  `scripts/generate-calling-codes.ts`. Country names come from Unicode CLDR, through the JavaScript
  `Intl` API when the page is built.
- **Country flags** (`public/flags/`): from [flag-icons](https://github.com/lipis/flag-icons) by
  Panayiotis Lipiridis and contributors, v7.6.0 (commit `0d8909b`), `flags/4x3`, under the MIT
  License, copied unchanged by `scripts/generate-flags.ts`.

## Fonts

Self-hosted from Fontsource. Both are under the SIL Open Font License 1.1.

| Family                     | Package                                           | Version | Use             |
| -------------------------- | ------------------------------------------------- | ------- | --------------- |
| Instrument Serif           | `@fontsource/instrument-serif`                    | 5.3.0   | Wordmark only   |
| Atkinson Hyperlegible Next | `@fontsource-variable/atkinson-hyperlegible-next` | 5.3.0   | Everything else |

## Illustrations and icons

- `public/brand/favicon.svg`: original placeholder mark, drawn for this project.
- Hero stand-ins (the hill-country train, stilt fishing on the south coast, Sigiriya at first light):
  original, drawn in code for this project (`src/ui/illustrations/scenes.ts`).
- `public/textures/grain.png`: a generated noise tile, made for this project.
