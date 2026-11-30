# Design

Living style guide. Rules come from `AGENTS.md` §7 (look and feel) and §8 (voice). This file records
the choices made within them.

## Status

**Round two approved (2026-11-29) and being built.** Slice 1a (ADR-0018) ships the tokens, fonts,
header, hero slideshow and trip planner up to the drawn route. Round one offered three directions.
None was picked as a whole, and the feedback below shaped round two. The mockups for both rounds are
in the "Hansika Art Directions" artifact (a private link the builder holds).

Decided since round two was first shown (2026-11-29): the home page opens on a photo slideshow with
the map below it, route lines follow main-road corridors as a rough sketch (see "Hero slideshow"
and "Routes"), and there is no WebGL or 3D moment (ADR-0017).

Phase 0 still ships the plain placeholder shell. The colours in `brand.config.ts` and the interim font
stacks in `src/ui/styles/global.css` change once round two is approved.

---

## Round one and its feedback (2026-11-28)

The three options were A "Stamp and Postmark" (the postcard leads), B "Survey Sheet" (the map leads)
and C "Hill Country Express" (the magazine leads).

**Kept**

- From B: the route drawing, **but only after the visitor has picked their places**. A route shown up
  front reads as "this is the only trip we do". Also the "Hansika Travels" wordmark in Instrument
  Serif, Atkinson Hyperlegible Next for body copy, the blues, the paper-like background and the map
  theme.
- From C: the art style of the hill-country train illustration. The ticket-stub tear, if it is
  meaningful and never annoying. The travel-magazine feel, taken further than C took it.

**Dropped**

- A: the beige ("typical AI beige"), its illustration style and the whole postcard theme.
- B: invented labels such as "Sheet 1", and the typical AI-generated font set (monospace labels,
  handwriting notes, a serif headline with an italic coloured phrase).
- C: invented labels such as "Plate 1", promises nobody can keep ("Window seat. Trust us."), the
  uppercase typewriter navigation (hard to read), the dark ink palette and the heavy dark colour
  blocks.

**From the owner's research.** Most popular hotel and travel-agency sites overcomplicate things. They
use low-quality hero videos that look like 480p, have contrast and readability problems, and add
decoration that wastes visitors' time without adding value.

## Reference sites (supplied 2026-11-29)

| Site                                  | What to learn from it                                                                                                               |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Husqvarna Vitpilen 401 (product page) | White and light-grey grounds, one neo-grotesk family, big sharp photography, numbered chapters ("01. The lines"), one accent colour |
| Prime Racing (Sri Lanka)              | One scroll-driven cinematic reveal, then a plain, useful page. WhatsApp and call buttons where you need them                        |
| Koenigsegg                            | Studio-quality imagery, high contrast, confident type with very little else around it                                               |
| Granbell Hotel Colombo                | Teal and blue used with restraint, bold headlines over strong photography, clear "check availability" action                        |
| Red Dot Tours                         | Off-white (not beige) ground, calm typography, trips browsable "by trip type" or "by month"                                         |

**What they share:** large, sharp imagery; one clean type family with strong hierarchy and contrast;
white or off-white grounds with colour used sparingly; few navigation items with obvious actions; and
at most one cinematic moment. We take principles from them, never their layouts, assets or branding.

---

## Round two: "Island Atlas" (proposed)

**Idea.** A clean, fast travel magazine built around a map of the island that you draw your own trip
on.

### Key screens

- **Home, first screen.** Wordmark and four plain navigation links, with "Plan a trip" as the one
  button. Below the header, a full-width photo slideshow. The headline ("Come see the island the way
  we do.") and two actions sit on a solid panel over the bottom-left of the photo, so they stay
  readable on any picture.
- **Home, next section: the map.** "Where do you want to go?" with the line "Pick a few places. We'll
  draw the route, find the driver and tell you honestly when to go." beside the island map, which
  shows place pins and **no route**.
- **Planning a trip.** Visitors tap places on the map, or tick them in the list beside it, which is
  also the map's text alternative. With two or more places picked, "Draw my route" draws a round trip
  from the airport through them in a sensible order, presented as a rough sketch (see "Routes").
  Changing the picks clears the route until they ask again. Then come dates, party size and contact
  details (the enquiry builder, `AGENTS.md` §6).
- **Confirmation.** The request becomes a ticket. Its stub, which carries the reference code, tears
  off once, about 0.7 s, with no click needed. The visitor keeps the stub, with a copy button for the
  code. With reduced motion it is shown already torn.
- **Tour pages and journal.** Magazine layout: a short kicker in plain words, a big headline, a
  standfirst, one large image with a caption, a pull quote, numbered days ("Day 1", "Day 2", which
  are real sequences) and a "trip at a glance" panel with that tour's rough route on a small map.
  Tours are browsable by region on the map, and later by month.

### Hero slideshow

Kronoz asked for several large, wallpaper-like photos that change on their own or by hand
(2026-11-29).

- **Content.** Three to five large photos, each with a short caption naming the place and the
  photographer credit. The first photo is the strongest, because most visitors only see the first
  slide. Nothing important appears only on later slides.
- **Behaviour.** A crossfade (about 0.9 s) every 7 seconds. Previous and next buttons, one dot per
  photo, swipe on touch screens, and a pause/play button (WCAG 2.2.2). The slideshow pauses while the
  pointer or keyboard focus is on it, while it is off screen and while the tab is hidden. It stops for
  good once the visitor picks a photo. With `prefers-reduced-motion`, it never advances on its own and
  changes without a fade.
- **Accessibility.** The photo area is labelled as a carousel and each photo as a slide ("2 of 3:
  Galle"). The caption is announced only when the visitor changes photos, never while it plays by
  itself.
- **Performance.** The first photo is the LCP image: preloaded, responsive (`srcset`), AVIF or WebP,
  aiming for about 200 KB at desktop width. Each later photo loads just before it is shown, and
  visitors with Save-Data get the first photo only. No video.

### Routes

Routes are there to show the shape of a trip, not a promise of the road. On the day, the road depends
on traffic, weather and detours, and guests sometimes skip a stop because they are tired.

- **Drawing.** Lines follow a coarse graph of the island's main road corridors (about 30 towns and
  junctions), so they never cross the sea. Each corridor has a rough pace (expressway, main road or
  winding hill road), and the quickest route by that measure is found between consecutive stops, so
  the line takes the Southern Expressway to Yala rather than the hill roads through Ella. The hills
  have more than one way out (Kandy, the A7 past Hatton, the A4 through Ratnapura), so a trip
  through the hill country makes a loop instead of driving back the way it came. Each leg is
  smoothed with corner cutting (Chaikin), which keeps every stop exactly on the line. Unit tests
  confirm that every corridor, the smoothed route between every pair of stops, and every drawn
  two-place trip stay inside the island outline.
- **There and back.** A road the trip drives twice (out to Jaffna and back, say) is drawn as two
  lines side by side, the second on its own left, as Sri Lanka drives on the left, or on its right
  where the left would be the sea. One line would hide that the road is driven twice.
- **Order.** For a visitor's picks, the round trip from the airport with the least driving effort,
  where the drive back to the airport counts one and a half times: guests fly home that day, so the
  trip ends near the airport when that costs little (all thirteen places run clockwise from
  Anuradhapura and finish at Colombo). Nobody drives past a stop to come back for it later. Exact for
  up to 13 stops (ADR-0025).
- **Places.** The places on the map come from `places.config.ts`, one line each, so the owner's list
  can change without touching code. Each names a town on the road sketch. Unit tests catch a place
  that is not on the sketch and a name that would run into another; an e2e test checks the rendered
  labels.
- **Picking many.** "Select all" and "Clear all" sit above the list: most round trips see most of
  the island, and unticking a few is quicker than ticking ten.
- **Words.** The line is always labelled as rough: "A rough sketch, not a fixed plan. On the day, the
  roads depend on traffic and weather, and if you're tired we skip a stop. That's normal, and we'll
  sort it out together." No distances or driving times are shown on the map.

### Type

| Role                              | Font                               | Notes                                                       |
| --------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| Wordmark                          | Instrument Serif 400               | Wordmark only. Nowhere else                                 |
| Headlines                         | Atkinson Hyperlegible Next 700     | Tight tracking (about −0.02em), sentence case               |
| Body, navigation, buttons, labels | Atkinson Hyperlegible Next 400–600 | Body 17–18 px, never below 16 px; navigation in plain words |
| Pull quotes                       | Atkinson Hyperlegible Next 300     | Large sizes only (light weights stay above 28 px)           |

Both fonts are under the SIL Open Font License and on Fontsource. No monospace, typewriter or
handwriting faces.

### Colour

Ratios are calculated for flat colour on paper `#F3F4F0` unless stated (WCAG AA needs 4.5 for body
text and 3 for large text and graphics).

| Token       | Hex       | Contrast                 | Use                                                |
| ----------- | --------- | ------------------------ | -------------------------------------------------- |
| `paper`     | `#F3F4F0` | –                        | Ground. Cool off-white, never beige                |
| `white`     | `#FFFFFF` | –                        | Panels, land on the map                            |
| `text`      | `#15212B` | 14.8 : 1                 | Headlines and body                                 |
| `muted`     | `#4A5763` | 6.7 : 1                  | Secondary text, captions                           |
| `blue`      | `#1D5C8A` | 6.4 : 1; white on it 7.1 | Buttons, links, picked pins, focus                 |
| `deep-blue` | `#123E5F` | 10.1 : 1                 | Hover states, darkest illustration tone            |
| `sea`       | `#DCE8EE` | text on it 13.1 : 1      | Sea on the map, lightest illustration tone         |
| `route`     | `#B6452A` | 4.9 : 1; white on it 5.4 | The drawn route and its stop numbers. Nothing else |
| `hill`      | `#6E8F5E` | 3.3 : 1                  | Contour lines only (graphics)                      |

### Illustration

Original SVG in the layered style of the round-one train scene: flat overlapping hills, dotted tea
rows and clean silhouettes, drawn in a range of blues between `deep-blue` and `sea`. Illustrations sit
alongside free-licence photography, never instead of a photo the page needs.

### Motion

- Only motion that tells the visitor something or that they asked for: the route after picking, the
  stub after sending, a pin answering a tap, and the slow hero slideshow (with its pause button).
- No hero video, and no autoplaying video or sound. Pause anything off screen.
- Reduced-motion users get the final state immediately, and the slideshow stays still.

### Ground rules

- No beige, no dark colour-block themes, no glossy dark themes.
- No uppercase letter-spaced labels and no invented labels ("Sheet 1", "Plate 1").
- Never promise what we cannot control: seats, weather, wildlife, crowds, train times, exact routes.
- Text at 16 px or more, contrast AA or better everywhere. Text never sits straight on a photo; it
  goes on a solid panel.
- Phone first: the slideshow swipes, and the map and the main action work one-handed.

### Open question for Kronoz

- **"Affinity-like theme".** Read here as the dark, glossy, heavy-colour look of the Affinity apps.
  Correct?

(Answered: the hero is photos first, and the WebGL moment is dropped.)

---

## Rules already in force

- No Tailwind default palette or fonts (they are removed in `global.css`), so nothing ships the stock
  look by accident.
- No inline styles or scripts: the CSP allows only hashed Astro runtime snippets (ADR-0006).
- Focus is always visible (3 px outline, 3 px offset). A skip link is the first focusable element.
- `prefers-reduced-motion` turns animation and transitions off globally.
- Copy lives in `src/ui/content/`, in the warm-local-friend voice. Admin copy will be plain and calm.
