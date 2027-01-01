import { bravoFarmsKettlemanCity, bravoFarmsTraver, type CreditedPhoto } from "@/lib/photos";

// Single source of truth for the case studies and projects: the /work
// index renders both, the home page and the service pages take their cards
// from here, the voip and bravo-farms pages their outcome panels, and
// /services/software lists the projects. Each full case study lives at its
// own route under /work/<slug>.

export type CaseStudy = {
  slug: string;
  href: string;
  title: string;
  category: string;
  summary: string;
  /** The short version, for a card on the home page or a service page. */
  brief: string;
  tags: string[];
  year: string;
  status: string;
  preview?: string;
  outcome?: {
    logo: string;
    logoAlt: string;
    /** Struck through beside `after`; left out when there is no "before". */
    before?: string;
    after: string;
    caption: string;
    /** Faded in behind the logo. In a hero the panel credits it itself;
     *  /work credits the cards' under the grid, since a card is a link. */
    backdrop?: CreditedPhoto;
  };
};

export const caseStudies: CaseStudy[] = [
  {
    slug: "italesowell",
    href: "/work/italesowell",
    title: "iTaleSoWell",
    category: "Creator platform",
    summary:
      "Dark short fiction by Aniken D. Robinson, scattered across five platforms that each owned a slice of his audience. VTS built him an address of his own: a masked host, thirty-four tales with cover art and an ePub apiece, a reader built for phones, a mailing list on his own domain, and the back office he writes them in.",
    brief:
      "An author's site: thirty-four stories with cover art and an ePub each, a reader built for phones, a mailing list, and the back office the author runs it all from.",
    tags: ["SvelteKit", "PostgreSQL", "Editorial back office", "ePub generation", "SES"],
    year: "2026",
    status: "Live",
    // Path relative to src/assets/images, resolved to a build-time
    // import by the page so Astro can size it. Not a public URL.
    preview: "work/italesowell/hero.webp",
  },
  {
    slug: "pipetree",
    href: "/work/pipetree",
    title: "Pipetree",
    category: "Custom software",
    summary:
      "An operations platform for crossbore CCTV pipe inspection. Operators enter typed field data; the system derives a live infrastructure graph; project managers resolve problems inline on the graph. In daily production from early 2026 until July 2026, and released open source under AGPL.",
    brief:
      "Field operations for crossbore sewer inspection: crews enter what they find, and the office sees the network it adds up to. In daily use from early 2026 until July 2026.",
    tags: ["Next.js", "PostgreSQL", "PWA", "Self-hosted"],
    year: "2026",
    status: "Open source",
    preview: "work/pipetree/project-mainline.webp",
  },
  {
    slug: "voip",
    href: "/work/voip",
    title: "POTS-to-VoIP Migration",
    category: "Telecom advocacy",
    summary:
      "A 47-year AT&T customer was paying ~$945/month for copper POTS lines and got hit with an unauthorized $5,000 contract when they tried to leave. VTS ran the audit, built the case, won an FCC complaint in 15 days, and migrated them to VoIP for a fraction of the cost.",
    brief:
      "A $945 monthly phone bill cut to under $50, and an unauthorized $5,000 contract defeated with an FCC complaint in 15 days.",
    tags: ["Telecom audit", "FCC advocacy", "VoIP", "Number porting"],
    year: "2026",
    status: "Client engagement",
    outcome: {
      logo: "work/voip/bravo-farms-logo.png",
      logoAlt: "Bravo Farms",
      before: "$945/mo",
      after: "under $50/mo",
      caption: "FCC complaint won in 15 days · $10k+/yr saved",
      backdrop: bravoFarmsTraver,
    },
  },
  {
    slug: "bravo-farms",
    href: "/work/bravo-farms",
    title: "Bravo Farms",
    category: "Managed IT",
    summary:
      "A family business since 1979, with two stores. VTS has looked after its IT since 2021: seventeen machines under remote management, register backups verified before they go off-site, the phones, the online store, and a written record of how each store actually works.",
    brief:
      "Two stores, seventeen machines managed remotely, register backups verified before they go off-site, and phones, the online store and the paperwork looked after.",
    tags: ["Remote management", "Verified backups", "Point of sale", "VoIP", "Online store"],
    year: "2021–",
    status: "Ongoing",
    outcome: {
      logo: "work/voip/bravo-farms-logo.png",
      logoAlt: "Bravo Farms",
      after: "Since 2021",
      caption: "2 stores · 17 machines · backups verified off-site",
      backdrop: bravoFarmsKettlemanCity,
    },
  },
];

/** The case study with this slug. A slug that matches none fails the build. */
export const caseStudy = (slug: string): CaseStudy => {
  const hit = caseStudies.find((cs) => cs.slug === slug);
  if (!hit) throw new Error(`No case study called ${slug}`);
  return hit;
};

// Work that is real but not finished: shown so the range is visible,
// labelled so nobody mistakes it for a shipped product. Each moves to
// caseStudies, with a page, when it ships.
export type Project = {
  title: string;
  category: string;
  summary: string;
  status: string;
  tags: string[];
  /** The public source, when there is one. */
  href?: string;
  /** A screenshot, relative to src/assets/images, as for a case study. */
  preview?: string;
};

export const projects: Project[] = [
  {
    title: "Gumption",
    category: "Custom software",
    summary:
      "Label printing for a store counter, on any label printer: pick a product on a touchscreen, enter a quantity, print. It checks every label against the type size US food labels require, and refuses one rather than shrink it.",
    status: "In development",
    tags: ["Windows", ".NET", "Touchscreen", "Open source"],
    href: "https://github.com/TylerVigario/gumption",
    preview: "work/gumption/station.webp",
  },
  {
    title: "reckon",
    category: "Custom software",
    summary:
      "Invoicing and time tracking for a small trade business, self-hosted, with the books, invoices and timesheets kept in agreement by the database itself.",
    status: "In development",
    tags: ["SvelteKit", "PostgreSQL", "Self-hosted", "Open source"],
    href: "https://github.com/TylerVigario/reckon",
    preview: "work/reckon/today.webp",
  },
  {
    title: "Keel",
    category: "Custom software",
    summary:
      "A personal operating system you talk to. You tell an AI about your goals, work, money and health, and it files what matters as records. From them it works out a Direction score, a reality check on whether too much is on the plate.",
    status: "In development",
    tags: ["SvelteKit", "PostgreSQL", "AI"],
    preview: "work/keel/direction.webp",
  },
];
