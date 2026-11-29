/**
 * Brand configuration: the single place a rebrand happens (AGENTS.md §12).
 *
 * The owner's private fork edits this file and swaps the assets under `public/brand/`.
 * Nothing else in the codebase should hardcode the agency's name, contact details or palette.
 *
 * Every value flagged as a placeholder below is demo content and must be replaced before handover.
 * Run `pnpm placeholders` for the full checklist.
 */

/** A colour in #RRGGBB form. Fed into CSS custom properties by integrations/brand-tokens.ts. */
type HexColour = `#${string}`;

/** Round-two palette (docs/DESIGN.md). Each colour has one job; contrast ratios are listed there. */
interface BrandPalette {
  /** Page ground: cool off-white, never beige. */
  readonly paper: HexColour;
  /** Panels and land on the map. */
  readonly surface: HexColour;
  /** Headlines and body text. */
  readonly fg: HexColour;
  /** Secondary text and captions. */
  readonly muted: HexColour;
  /** Buttons, links, picked places, focus. */
  readonly blue: HexColour;
  /** Hover states and the darkest illustration tone. */
  readonly deepBlue: HexColour;
  /** Sea on the map and the lightest illustration tone. */
  readonly sea: HexColour;
  /** The drawn route and its stop numbers. Nothing else. */
  readonly route: HexColour;
  /** Contour lines only. */
  readonly hill: HexColour;
}

interface BrandContact {
  /**
   * E.164 phone number, for example "+94...". `null` in demo mode.
   * Never put a made-up number here: it could belong to a real person (AGENTS.md §2.5).
   */
  readonly phoneE164: string | null;
  /** E.164 WhatsApp number used for wa.me links. `null` in demo mode. */
  readonly whatsappE164: string | null;
  /** Public enquiry address. Demo builds use example.com. */
  readonly email: string;
  /** Postal address lines, or `null` until the owner supplies them. */
  readonly addressLines: readonly string[] | null;
}

export interface BrandConfig {
  readonly name: string;
  readonly shortName: string;
  readonly tagline: string;
  readonly siteUrl: string;
  readonly contact: BrandContact;
  readonly social: readonly { readonly label: string; readonly url: string }[];
  readonly legal: {
    readonly tradingName: string | null;
    readonly registrationNumber: string | null;
  };
  readonly palette: BrandPalette;
  /** True while any brand value above is demo content. */
  readonly isPlaceholder: boolean;
}

export const brand = {
  // PLACEHOLDER: provisional brand name; a rebrand is possible (AGENTS.md §1).
  name: 'Hansika Travels',
  shortName: 'Hansika',
  tagline: 'Come see the island the way we do.',
  // PLACEHOLDER: replace with the production domain once it is chosen.
  siteUrl: 'https://hansika-travels.example.com',
  contact: {
    // PLACEHOLDER: real numbers arrive at handover. Unset means the UI explains instead of linking.
    phoneE164: null,
    whatsappE164: null,
    // PLACEHOLDER: example.com is reserved for documentation and never delivers mail.
    email: 'hello@example.com',
    addressLines: null,
  },
  social: [],
  legal: {
    // PLACEHOLDER: never invent registration or licence details (AGENTS.md §2.5).
    tradingName: null,
    registrationNumber: null,
  },
  // Round-two "Island Atlas" palette, approved 2026-11-29 (docs/DESIGN.md, ADR-0018).
  palette: {
    paper: '#F3F4F0',
    surface: '#FFFFFF',
    fg: '#15212B',
    muted: '#4A5763',
    blue: '#1D5C8A',
    deepBlue: '#123E5F',
    sea: '#DCE8EE',
    route: '#B6452A',
    hill: '#6E8F5E',
  },
  isPlaceholder: true,
} as const satisfies BrandConfig;
