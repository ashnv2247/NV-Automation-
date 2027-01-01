// Central static asset registry for HIVE — The Dispatch Room.
// Keep all /hive/* paths centralized here.
export const hiveHeaders = {
  home: "/hive/headers/home.webp",
  websiteContent: "/hive/headers/website-content.webp",
  events: "/hive/headers/events.webp",
  businesses: "/hive/headers/businesses.webp",
  offers: "/hive/headers/offers.webp",
  magazines: "/hive/headers/magazines.webp",
  reviewInbox: "/hive/headers/review-inbox.webp",
  reviewDetail: "/hive/headers/review-detail.webp",
  socialMedia: "/hive/headers/social-media.webp",
  outreach: "/hive/headers/outreach.webp",
  aiEmployees: "/hive/headers/ai-employees.webp",
  activity: "/hive/headers/activity.webp",
  settings: "/hive/headers/settings.webp"
} as const;

export const hiveTextures = {
  paper: "/hive/textures/ivory-paper.webp",
  charcoal: "/hive/textures/charcoal-metal.webp",
  olive: "/hive/textures/olive-steel.webp",
  amber: "/hive/textures/amber-enamel.webp"
} as const;

export const hiveSprites = {
  tray: "/hive/sprites/sorting-tray.png",
  stamp: "/hive/sprites/date-stamp.png",
  lamp: "/hive/sprites/amber-lamp.png",
  folder: "/hive/sprites/manila-folder.png"
} as const;

export const hiveBrand = {
  mark: "/hive/brand/hive-mark.png",
  favicon: "/hive/brand/hive-favicon.png"
} as const;

export type HiveHeaderKey = keyof typeof hiveHeaders;
