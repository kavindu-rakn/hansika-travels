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
    selectAll: 'Select all',
    clearAll: 'Clear all',
    draw: 'Draw my route',
    needTwo: 'Pick at least two places.',
    needOneMore: 'Pick one more place.',
    picked: (count: number) => `${String(count)} places picked.`,
    orderLabel: 'A rough order for your trip',
    airport: 'Airport',
    backToAirport: 'Back to the airport',
    sketchNote:
      "A rough sketch, not a fixed plan. On the day, the roads depend on traffic and weather, and if you're tired we skip a stop. That's normal, and we'll sort it out together.",
    nextStep: 'Next: when are you coming?',
    noScript: 'The map needs JavaScript to draw a route. You can still tick the places you like.',
  },
  enquiry: {
    kicker: 'Tell us about your trip',
    heading: 'A few details, then we take it from here',
    intro: "Three short steps. We'll come back to you with a plan, not a sales pitch.",
    placesLabel: 'Your places',
    noPlaces: "None picked yet. That's fine: tell us what you like and we'll suggest some.",
    changePlaces: 'Change them on the map',
    stepOf: (step: number, total: number) => `Step ${String(step)} of ${String(total)}`,
    next: 'Next',
    back: 'Back',
    send: 'Send my trip',
    sending: 'Sending…',
    when: {
      legend: 'When are you coming?',
      fixed: 'I know my dates',
      flexible: "I'm flexible",
      arrive: 'Arriving',
      leave: 'Leaving',
      month: 'Roughly when',
      nights: 'How many nights',
    },
    who: {
      legend: "Who's coming?",
      adults: 'Adults',
      children: 'Children',
      interestsLegend: 'What are you into? Pick any.',
      interests: {
        culture: 'Temples and history',
        wildlife: 'Wildlife',
        beaches: 'Beaches',
        'hill-country': 'Hill country',
        food: 'Food',
        trains: 'Trains',
        walking: 'Walks',
        'slow-pace': 'Taking it slow',
      },
    },
    contact: {
      legend: 'How should we reach you?',
      name: 'Your name',
      email: 'Email',
      phone: 'WhatsApp or phone (optional)',
      phoneHint: "Pick your country, then type your number as you'd dial it at home.",
      // The country button shows "Country" until one is picked, then its flag and code.
      country: 'Country',
      countryNone: 'Country code: not picked yet',
      countryPicked: (name: string, code: string) => `Country code: ${name}, +${code}`,
      findCountry: 'Find your country',
      countries: 'Countries',
      noCountry: 'No country by that name. Try another spelling, or its code, like +94.',
      phonePreview: (number: string) => `We'll use ${number}.`,
      preferredLegend: 'Best way to reach you',
      preferredEmail: 'Email',
      preferredWhatsapp: 'WhatsApp',
      message: 'Anything else? (optional)',
      messageHint: 'A must-see, a budget, a dislike of early mornings. Anything helps.',
      consent: 'You can use these details to plan this trip with me.',
      // PLACEHOLDER: the real notice and privacy policy come with the owner's details (AGENTS.md §11.8).
      privacy:
        "We use your details only to reply about this trip, and delete them 12 months after we're done. This is a demo notice; the full privacy policy arrives with the real site.",
      // The public demo keeps no enquiries (ADR-0024).
      privacyDemo:
        'This is the demo, so nothing you send here is saved or read by anyone. Made-up details are fine; it works just the same.',
      humanCheck: 'Quick check that you are a person',
    },
    errors: {
      required: 'Please fill this in.',
      email: "That email doesn't look quite right.",
      phone: "That number doesn't look quite right. Check the country and the number.",
      needsCountry:
        'Which country is this number from? Pick it next to the number, or start the number with +.',
      needsPhone: 'Add a WhatsApp number, or pick email.',
      leaveBeforeArrive: 'Leaving needs to be after arriving.',
      pastDate: "That date's already gone.",
      tooFar: "That's a bit far ahead. Pick something within two years.",
      tooLong: "That's longer than we plan in one go (60 nights max). Tell us more in the message.",
      nights: 'Somewhere between 1 and 60 nights, please.',
      party: 'Between 1 and 20 adults, and up to 20 children.',
      consent: 'We need your OK to use these details.',
      generic: 'Please check this one.',
      humanCheck: "The person check didn't go through. Please tick it again, then send.",
      waitForCheck: "One moment: finishing the person check, then it's on its way.",
      rateLimited: "That's a lot of trips in a short time. Give it a few minutes, then try again.",
      unavailable:
        "We couldn't send this just now. Nothing's lost: your answers are still here. Try again in a minute, or email us your trip.",
      emailUs: 'Email us your trip',
      // Shown in demo mode, where no WhatsApp number is set (AGENTS.md §2.5).
      whatsappDemo: 'On the real site, a WhatsApp button goes here too.',
    },
    // The email the fallback link starts for the visitor, with their answers filled in.
    emailTrip: {
      subject: 'Trip enquiry',
      places: 'Places',
      dates: 'Dates',
      party: 'Who',
      interests: 'Into',
      message: 'Anything else',
      openToIdeas: 'open to ideas',
      roughly: (month: string, nights: string) =>
        `around ${month || '(month not set)'}, about ${nights || '?'} nights`,
      between: (arrive: string, leave: string) =>
        `${arrive || '(not set)'} to ${leave || '(not set)'}`,
      people: (adults: string, children: string) =>
        `${adults || '?'} adults, ${children || '0'} children`,
    },
    ticket: {
      kicker: 'Trip request received',
      heading: 'Round trip from the airport',
      flexibleHeading: 'Your trip, as a first sketch',
      sent: "Got it! We'll message you within a day to sort out the details.",
      // The public demo keeps no enquiries (ADR-0024): no promise of a reply.
      demoKicker: 'Demo ticket',
      notKept:
        "This is the demo, so nothing was sent or saved and nobody will be in touch. On the real site, we'd message you within a day to sort out the details.",
      referenceLabel: 'Your reference',
      keep: 'Keep this half',
      copy: 'Copy reference',
      copied: 'Copied.',
      copyFallback: 'Selected. Press Ctrl+C (or Cmd+C) to copy.',
      again: 'Plan another trip',
    },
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
