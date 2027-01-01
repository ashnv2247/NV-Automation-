/** Copy public/ into the Next.js public directory; keep existing business logic. */
const root = "/hive/social-media";
export const socialAssets = {
  headers: {
    overview: root + "/headers/overview.webp",
    campaigns: root + "/headers/campaigns.webp",
    studio: root + "/headers/content-studio.webp",
    calendar: root + "/headers/calendar.webp",
    newsletters: root + "/headers/newsletters.webp",
    team: root + "/headers/ai-team.webp",
    activity: root + "/headers/activity-logs.webp",
    reviewDetail: root + "/headers/review-detail.webp",
  },
  team: {
    harper: { artwork: root + "/team/harper.webp", avatar: root + "/avatars/harper.webp" },
    lisa: { artwork: root + "/team/lisa.webp", avatar: root + "/avatars/lisa.webp" },
    olivia: { artwork: root + "/team/olivia.webp", avatar: root + "/avatars/olivia.webp" },
  },
  empty: {
    campaigns: root + "/sprites/campaign-folder.png",
    studio: root + "/sprites/sorting-tray.png",
    overview: root + "/sprites/microphone.png",
    calendar: root + "/sprites/calendar.png",
    newsletters: root + "/sprites/newsletter-envelope.png",
  },
  shared: {
    paper: "/hive/textures/ivory-paper.webp",
    sidebar: "/hive/textures/charcoal-metal.webp",
    olive: "/hive/textures/olive-steel.webp",
    amber: "/hive/textures/amber-enamel.webp",
    mark: "/hive/brand/hive-mark.png",
    favicon: "/hive/brand/hive-favicon.png",
  },
} as const;
