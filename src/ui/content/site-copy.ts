/**
 * Site-wide copy in the "warm local friend" voice (AGENTS.md §8). Copy lives here, not in markup,
 * so it can be reviewed, reworded and handed over in one place.
 *
 * Banned: hidden gem, paradise, unforgettable, bucket list, immerse yourself, nestled, tapestry,
 * "authentic" as a selling point. Never promise seats, weather, wildlife, crowds or exact routes.
 */
export const siteCopy = {
  skipLink: 'Skip to content',
  meta: {
    description:
      'A small Sri Lankan travel agency. Tours, drivers, airport pickups and day trips, planned by people who live here.',
  },
  demoNotice: {
    label: 'About this demo',
    body: 'This is a demo site. Tours, prices and contact details are samples, not real offers.',
  },
  header: {
    homeLink: 'Home',
    planTrip: 'Plan a trip',
  },
  hero: {
    kicker: 'Private tours and drivers in Sri Lanka',
    action: 'Plan a trip',
    photosLabel: 'Photos of Sri Lanka',
    controlsLabel: 'Slideshow controls',
    previous: 'Previous photo',
    next: 'Next photo',
    pause: 'Pause the slideshow',
    play: 'Play the slideshow',
    slideLabel: (position: number, total: number, caption: string) =>
      `${String(position)} of ${String(total)}: ${caption}`,
    showPhoto: (position: number, total: number, caption: string) =>
      `Show photo ${String(position)} of ${String(total)}: ${caption}`,
  },
  planner: {
    kicker: 'Plan on the map',
    heading: 'Where do you want to go?',
    intro:
      "Pick a few places. We'll draw the route, find the driver and tell you honestly when to go.",
    mapHint: "Tap the places you'd like to see, or tick them in the list.",
    placesLegend: 'Places to see',
    draw: 'Draw my route',
    needTwo: 'Pick at least two places.',
    needOneMore: 'Pick one more place.',
    picked: (count: number) => `${String(count)} places picked.`,
    orderLabel: 'A rough order for your trip',
    airport: 'Airport',
    backToAirport: 'Back to the airport',
    sketchNote:
      "A rough sketch, not a fixed plan. On the day, the roads depend on traffic and weather, and if you're tired we skip a stop. That's normal, and we'll sort it out together.",
    // PLACEHOLDER: replaced by the enquiry form (dates, party, contact) in the next slice.
    nextStep:
      "Next you'll tell us your dates, who's coming and how to reach you. That part of this demo is still being built.",
    noScript: 'The map needs JavaScript to draw a route. You can still tick the places you like.',
  },
  notFound: {
    title: 'Wrong turn',
    heading: 'Wrong turn. Happens to the best of us.',
    body: "This road doesn't go anywhere. Let's head back to the start and try another way.",
    backLink: 'Back to the start',
  },
  serverError: {
    title: 'Something broke',
    heading: 'Our engine coughed.',
    body: 'Something went wrong on our side, not yours. Give it a minute and try again. If it keeps happening, send us this code so we can find out what happened:',
    backLink: 'Back to the start',
  },
} as const;
