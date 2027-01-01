// Central static asset registry for HIVE — The Dispatch Room: Social Media (Division B).
// Note: demo/ images under /hive/social-media/demo/ are excluded from production UI.
const root = "/hive/social-media";

export const socialAssets = {
  headers: {
    overview: `${root}/headers/overview.webp`,
    campaigns: `${root}/headers/campaigns.webp`,
    studio: `${root}/headers/content-studio.webp`,
    calendar: `${root}/headers/calendar.webp`,
    newsletters: `${root}/headers/newsletters.webp`,
    team: `${root}/headers/ai-team.webp`,
    activity: `${root}/headers/activity-logs.webp`,
    reviewDetail: `${root}/headers/review-detail.webp`
  },
  team: {
    harper: { artwork: `${root}/team/harper.webp`, avatar: `${root}/avatars/harper.webp` },
    lisa: { artwork: `${root}/team/lisa.webp`, avatar: `${root}/avatars/lisa.webp` },
    olivia: { artwork: `${root}/team/olivia.webp`, avatar: `${root}/avatars/olivia.webp` }
  },
  empty: {
    campaigns: `${root}/sprites/campaign-folder.png`,
    studio: `${root}/sprites/sorting-tray.png`,
    overview: `${root}/sprites/microphone.png`,
    calendar: `${root}/sprites/calendar.png`,
    newsletters: `${root}/sprites/newsletter-envelope.png`
  }
} as const;

export function getSocialEmployeeAssets(name?: string | null) {
  const key = (name ?? "").trim().toLowerCase();
  if (key.includes("harper")) return socialAssets.team.harper;
  if (key.includes("lisa")) return socialAssets.team.lisa;
  if (key.includes("olivia")) return socialAssets.team.olivia;
  return null;
}
