/**
 * Hero slideshow photos (docs/DESIGN.md, "Hero slideshow"). The strongest photo goes first,
 * because most visitors only ever see the first slide.
 *
 * PLACEHOLDER: these are code-drawn stand-ins. Each becomes a free-licence photo (Unsplash or
 * Pexels), self-hosted, with the photographer credited here and in CREDITS.md.
 */
export interface HeroSlide {
  readonly scene: 'train' | 'coast' | 'sigiriya';
  /** Names the place. Shown on the photo and read out when a visitor changes slides. */
  readonly caption: string;
  /** Photographer credit, or a note that this is a stand-in. */
  readonly credit: string;
  /** Text alternative for the image itself. */
  readonly alt: string;
  readonly isPlaceholder: boolean;
}

export const heroSlides: readonly HeroSlide[] = [
  {
    scene: 'train',
    caption: 'The hill-country line',
    credit: 'Drawing, standing in for a photo',
    alt: 'A blue train crossing an arched stone viaduct between hills covered in rows of tea bushes.',
    isPlaceholder: true,
  },
  {
    scene: 'coast',
    caption: 'Stilt fishing on the south coast',
    credit: 'Drawing, standing in for a photo',
    alt: 'Fishermen perched on wooden stilts in the sea at sunset, with a palm tree leaning in from the shore.',
    isPlaceholder: true,
  },
  {
    scene: 'sigiriya',
    caption: 'Sigiriya at first light',
    credit: 'Drawing, standing in for a photo',
    alt: 'The flat-topped Sigiriya rock rising above layers of forest in early morning light.',
    isPlaceholder: true,
  },
];
