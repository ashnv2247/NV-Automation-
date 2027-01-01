import {
  AgentRecord,
  AgentRunRecord,
  AuditLogRecord,
  ContentItemRecord,
  ContentReviewRecord,
  ContentRevisionRecord,
  ExternalContentMappingRecord,
  LookupItem,
  NotificationRecord,
  PermissionKey,
  ProfileRecord,
  PublicationAttemptRecord,
  PublicationDestinationRecord,
  PublicationJobRecord,
  RoleName,
  RoleRecord,
  WorkflowApprovalPolicyRecord,
  WorkflowRecord
} from "@/types/domain";

export const ALL_PERMISSIONS: PermissionKey[] = [
  "events.read",
  "events.create",
  "events.update",
  "events.review",
  "events.archive",
  "businesses.read",
  "businesses.create",
  "businesses.update",
  "businesses.review",
  "businesses.archive",
  "offers.read",
  "offers.create",
  "offers.update",
  "offers.review",
  "offers.archive",
  "media.read",
  "media.upload",
  "publications.read",
  "publications.claim",
  "publications.report",
  "publications.retry",
  "agents.read",
  "agents.manage",
  "workflows.read",
  "workflows.configure",
  "audit.read",
  "settings.manage",
  "leads.read", "leads.write", "leads.import", "leads.convert",
  "contacts.read", "contacts.write", "segments.read", "segments.write",
  "templates.read", "templates.write", "campaigns.read", "campaigns.write",
  "campaigns.mark_ready", "campaigns.change_execution_state",
  "suppressions.read", "suppressions.write",
  "social_campaigns.read", "social_campaigns.write", "social_campaigns.run",
  "social_content.read", "social_content.review",
  "social_newsletters.read", "social_newsletters.review",
  "social_employees.read",
  "social_activity.read"
];

export const ROLE_PERMISSION_MAP: Record<RoleName, PermissionKey[]> = {
  super_admin: ALL_PERMISSIONS,
  operations_manager: ALL_PERMISSIONS.filter((p) => p !== "settings.manage" && p !== "agents.manage" && p !== "suppressions.write"),
  reviewer: [
    "events.read",
    "events.review",
    "businesses.read",
    "businesses.review",
    "offers.read",
    "offers.review",
    "media.read",
    "publications.read",
    "agents.read",
    "workflows.read",
    "audit.read",
    "leads.read", "contacts.read", "segments.read", "templates.read", "campaigns.read", "suppressions.read",
    "social_campaigns.read",
    "social_content.read", "social_content.review",
    "social_newsletters.read", "social_newsletters.review",
    "social_employees.read",
    "social_activity.read"
  ],
  viewer: [
    "events.read",
    "businesses.read",
    "offers.read",
    "media.read",
    "publications.read",
    "agents.read",
    "workflows.read",
    "audit.read",
    "leads.read", "contacts.read", "segments.read", "templates.read", "campaigns.read",
    "social_campaigns.read",
    "social_content.read",
    "social_newsletters.read",
    "social_employees.read",
    "social_activity.read"
  ]
};

export function createDevSeedState() {
  const now = new Date("2026-12-02T10:00:00.000Z");
  const isoOffset = (hoursOffset: number) => new Date(now.getTime() + hoursOffset * 3600_000).toISOString();

  const roles: RoleRecord[] = [
    { id: "10000000-0000-0000-0000-000000000001", name: "super_admin", display_name: "Super Admin", description: "Full platform administration" },
    { id: "10000000-0000-0000-0000-000000000002", name: "operations_manager", display_name: "Operations Manager", description: "Workflows and publication operations" },
    { id: "10000000-0000-0000-0000-000000000003", name: "reviewer", display_name: "Reviewer", description: "Content review and approvals" },
    { id: "10000000-0000-0000-0000-000000000004", name: "viewer", display_name: "Viewer", description: "Read-only access" }
  ];

  const profiles: ProfileRecord[] = [
    {
      id: "11000000-0000-0000-0000-000000000001",
      auth_user_id: "auth-admin-1",
      full_name: "Claire Vance [Dev Admin]",
      email: "admin@neighbourhoodvoice.local",
      avatar_url: null,
      role_id: roles[0]!.id,
      role_name: "super_admin",
      status: "active",
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    },
    {
      id: "11000000-0000-0000-0000-000000000002",
      auth_user_id: "auth-ops-1",
      full_name: "Marcus Reid [Dev Ops]",
      email: "ops@neighbourhoodvoice.local",
      avatar_url: null,
      role_id: roles[1]!.id,
      role_name: "operations_manager",
      status: "active",
      created_at: isoOffset(-600),
      updated_at: isoOffset(-12)
    },
    {
      id: "11000000-0000-0000-0000-000000000003",
      auth_user_id: "auth-rev-1",
      full_name: "Hannah Patel [Dev Reviewer]",
      email: "reviewer@neighbourhoodvoice.local",
      avatar_url: null,
      role_id: roles[2]!.id,
      role_name: "reviewer",
      status: "active",
      created_at: isoOffset(-500),
      updated_at: isoOffset(-6)
    },
    {
      id: "11000000-0000-0000-0000-000000000004",
      auth_user_id: "auth-view-1",
      full_name: "Samira Lin [Dev Viewer]",
      email: "viewer@neighbourhoodvoice.local",
      avatar_url: null,
      role_id: roles[3]!.id,
      role_name: "viewer",
      status: "active",
      created_at: isoOffset(-400),
      updated_at: isoOffset(-2)
    }
  ];

  const workflows: WorkflowRecord[] = [
    {
      id: "30000000-0000-0000-0000-000000000001",
      workflow_code: "W01",
      name: "Research, Data Submission, Selection and Approval",
      description: "External research agents submit structured events, business profiles, and offers for human review.",
      enabled: true,
      configuration: { timezone: "Australia/Melbourne", batch_max_items: 50, auto_queue_on_approval: true },
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    },
    {
      id: "30000000-0000-0000-0000-000000000002",
      workflow_code: "W04B",
      name: "Neighbourhood Voice Website Publishing",
      description: "Authorized publishing agents claim approved jobs and publish content to Neighbourhood Voice.",
      enabled: true,
      configuration: { destination: "neighbourhood_voice_website", claim_lease_seconds: 300 },
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    }
  ];

  const approvalPolicies: WorkflowApprovalPolicyRecord[] = [
    {
      id: "31000000-0000-0000-0000-000000000001",
      workflow_id: workflows[0]!.id,
      content_type: "event",
      approval_required: true,
      separate_publication_approval: true,
      required_reviewer_role: "reviewer",
      updated_by: profiles[0]!.id,
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    },
    {
      id: "31000000-0000-0000-0000-000000000002",
      workflow_id: workflows[0]!.id,
      content_type: "business",
      approval_required: true,
      separate_publication_approval: true,
      required_reviewer_role: "reviewer",
      updated_by: profiles[0]!.id,
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    },
    {
      id: "31000000-0000-0000-0000-000000000003",
      workflow_id: workflows[0]!.id,
      content_type: "offer",
      approval_required: true,
      separate_publication_approval: true,
      required_reviewer_role: "reviewer",
      updated_by: profiles[0]!.id,
      created_at: isoOffset(-720),
      updated_at: isoOffset(-24)
    }
  ];

  const agents: AgentRecord[] = [
    {
      id: "40000000-0000-0000-0000-000000000001",
      agent_code: "MUSE-W01",
      name: "Content Research Agent",
      description: "Discovers and submits local events, business profiles, and offers with source references.",
      provider: "Muse",
      workflow_id: workflows[0]!.id,
      workflow_code: "W01",
      status: "active",
      permissions: [
        "events.read", "events.create", "events.update",
        "businesses.read", "businesses.create", "businesses.update",
        "offers.read", "offers.create", "offers.update",
        "media.read", "media.upload"
      ],
      last_seen_at: isoOffset(-2),
      last_activity_at: isoOffset(-2),
      created_at: isoOffset(-720),
      updated_at: isoOffset(-2)
    },
    {
      id: "40000000-0000-0000-0000-000000000002",
      agent_code: "MUSE-W04B",
      name: "Website Publishing Agent",
      description: "Claims approved publication jobs and publishes content to the Neighbourhood Voice website.",
      provider: "Muse",
      workflow_id: workflows[1]!.id,
      workflow_code: "W04B",
      status: "active",
      permissions: [
        "events.read", "businesses.read", "offers.read", "media.read",
        "publications.read", "publications.claim", "publications.report"
      ],
      last_seen_at: isoOffset(-1),
      last_activity_at: isoOffset(-1),
      created_at: isoOffset(-720),
      updated_at: isoOffset(-1)
    }
  ];

  const destinations: PublicationDestinationRecord[] = [
    {
      id: "50000000-0000-0000-0000-000000000001",
      destination_code: "neighbourhood_voice_website",
      name: "Neighbourhood Voice Website",
      destination_type: "website",
      enabled: true,
      configuration: { mode: "development_simulator", requires_business_external_id_for_offers: true }
    }
  ];

  const eventTypes: LookupItem[] = [
    { id: "et-1", slug: "community-event", name: "Community Event", description: null, is_active: true, sort_order: 10 },
    { id: "et-2", slug: "business-event", name: "Business Event", description: null, is_active: true, sort_order: 20 },
    { id: "et-3", slug: "workshop", name: "Workshop", description: null, is_active: true, sort_order: 30 },
    { id: "et-4", slug: "festival", name: "Festival", description: null, is_active: true, sort_order: 40 },
    { id: "et-5", slug: "market", name: "Market", description: null, is_active: true, sort_order: 50 },
    { id: "et-6", slug: "exhibition", name: "Exhibition", description: null, is_active: true, sort_order: 60 },
    { id: "et-7", slug: "networking-event", name: "Networking Event", description: null, is_active: true, sort_order: 70 },
    { id: "et-8", slug: "educational-event", name: "Educational Event", description: null, is_active: true, sort_order: 80 },
    { id: "et-9", slug: "charity-event", name: "Charity Event", description: null, is_active: true, sort_order: 90 },
    { id: "et-10", slug: "entertainment-event", name: "Entertainment Event", description: null, is_active: true, sort_order: 100 }
  ];

  const eventCategories: LookupItem[] = [
    { id: "ec-1", slug: "arts-culture", name: "Arts & Culture", description: null, is_active: true, sort_order: 10 },
    { id: "ec-2", slug: "food-drink", name: "Food & Drink", description: null, is_active: true, sort_order: 20 },
    { id: "ec-3", slug: "family-kids", name: "Family & Kids", description: null, is_active: true, sort_order: 30 },
    { id: "ec-4", slug: "health-wellness", name: "Health & Wellness", description: null, is_active: true, sort_order: 40 },
    { id: "ec-5", slug: "local-business", name: "Local Business", description: null, is_active: true, sort_order: 50 },
    { id: "ec-6", slug: "markets-fairs", name: "Markets & Fairs", description: null, is_active: true, sort_order: 60 }
  ];

  const businessCategories: LookupItem[] = [
    { id: "bc-1", slug: "hospitality", name: "Cafes & Restaurants", description: null, is_active: true, sort_order: 10 },
    { id: "bc-2", slug: "retail", name: "Local Retail", description: null, is_active: true, sort_order: 20 },
    { id: "bc-3", slug: "health-beauty", name: "Health & Beauty", description: null, is_active: true, sort_order: 30 },
    { id: "bc-4", slug: "professional-services", name: "Professional Services", description: null, is_active: true, sort_order: 40 },
    { id: "bc-5", slug: "home-trades", name: "Home & Trades", description: null, is_active: true, sort_order: 50 },
    { id: "bc-6", slug: "fitness-recreation", name: "Fitness & Recreation", description: null, is_active: true, sort_order: 60 }
  ];

  const offerTypes: LookupItem[] = [
    { id: "ot-1", slug: "percentage-discount", name: "Percentage Discount", description: null, is_active: true, sort_order: 10 },
    { id: "ot-2", slug: "fixed-discount", name: "Fixed Amount Off", description: null, is_active: true, sort_order: 20 },
    { id: "ot-3", slug: "bundle-deal", name: "Bundle Deal", description: null, is_active: true, sort_order: 30 },
    { id: "ot-4", slug: "free-trial", name: "Free Trial / Sample", description: null, is_active: true, sort_order: 40 },
    { id: "ot-5", slug: "seasonal-special", name: "Seasonal Special", description: null, is_active: true, sort_order: 50 }
  ];

  // Build 8 fictional businesses, 10 events, 15 offers
  const contentItems: ContentItemRecord[] = [];
  const revisions: ContentRevisionRecord[] = [];
  const reviews: ContentReviewRecord[] = [];
  const publicationJobs: PublicationJobRecord[] = [];
  const publicationAttempts: PublicationAttemptRecord[] = [];
  const externalMappings: ExternalContentMappingRecord[] = [];

  const bizNames = [
    ["Cedar & Bean Roasters [Dev]", "hospitality", "Fitzroy", "approved", true],
    ["Harbourside Bookshop [Dev]", "retail", "Williamstown", "approved", true],
    ["Bayside Pilates Studio [Dev]", "fitness-recreation", "Brighton", "approved", false],
    ["Oakwood Artisan Bakery [Dev]", "hospitality", "Carlton", "submitted", false],
    ["Northside Bike Workshop [Dev]", "home-trades", "Brunswick", "under_review", false],
    ["Linden Florist & Gifts [Dev]", "retail", "Hawthorn", "changes_requested", false],
    ["Wattle Street Dental [Dev]", "health-beauty", "Kew", "rejected", false],
    ["Elm Legal & Conveyancing [Dev]", "professional-services", "Richmond", "draft", false]
  ] as const;

  const bizIds: string[] = [];

  bizNames.forEach(([name, cat, locality, status, isPublished], idx) => {
    const itemId = `60000000-0000-0000-0000-00000000010${idx + 1}`;
    const revId = `61000000-0000-0000-0000-00000000010${idx + 1}`;
    bizIds.push(itemId);
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    contentItems.push({
      id: itemId,
      content_type: "business",
      current_revision_id: revId,
      approved_revision_id: status === "approved" ? revId : null,
      created_by_agent_id: agents[0]!.id,
      created_by_user_id: null,
      review_status: status,
      created_at: isoOffset(-48 + idx),
      updated_at: isoOffset(-12 + idx),
      archived_at: null
    });

    revisions.push({
      id: revId,
      content_item_id: itemId,
      revision_number: 1,
      submitted_by_agent_id: agents[0]!.id,
      submitted_by_user_id: null,
      run_id: null,
      submission_notes: `[DEV FIXTURE] Researched local business profile for ${name}.`,
      validation_warnings: [],
      duplicate_warnings: [],
      business_data: {
        business_name: name,
        slug,
        category_slug: cat,
        subcategory_slug: null,
        business_type: "Local Independent",
        short_description: `Fictional development fixture for ${name} in ${locality}.`,
        full_description: `${name} is a sample local business fixture used to demonstrate W01 research submission and W04B publishing.`,
        tags: [locality.toLowerCase(), cat],
        public_email: `hello@${slug.slice(0, 12)}.example.com`,
        public_phone: "03 9000 0000",
        official_website: `https://example.com/${slug}`,
        public_contact_name: "Manager",
        address_line_1: `${10 + idx} High Street`,
        address_line_2: null,
        locality,
        city: "Melbourne",
        state_region: "VIC",
        postal_code: `300${idx}`,
        country: "Australia",
        latitude: -37.81 + idx * 0.01,
        longitude: 144.96 + idx * 0.01,
        operating_hours: { mon_fri: "08:00-17:00", sat: "09:00-15:00" },
        temporary_closure_info: null,
        business_status: "operational",
        facebook_url: null,
        instagram_url: null,
        linkedin_url: null,
        other_urls: [],
        logo_media_id: null,
        cover_media_id: null,
        gallery_media_ids: [],
        research_notes: "Verified from official fixture directory.",
        verified_at: isoOffset(-24)
      },
      sources: [
        {
          id: `62000000-0000-0000-0000-00000000010${idx + 1}`,
          content_revision_id: revId,
          source_url: `https://example.com/directory/${slug}`,
          source_title: `${name} Official Listing`,
          source_type: "official_website",
          publisher_name: "Example Directory",
          accessed_at: isoOffset(-24),
          published_at: null,
          verification_status: status === "approved" ? "human_verified" : "agent_reported",
          verification_notes: null,
          created_at: isoOffset(-48 + idx)
        }
      ],
      media: [],
      created_at: isoOffset(-48 + idx)
    });

    if (status === "approved") {
      reviews.push({
        id: `63000000-0000-0000-0000-00000000010${idx + 1}`,
        content_item_id: itemId,
        content_revision_id: revId,
        decision: "approved",
        reviewer_user_id: profiles[2]!.id,
        reviewer_name: profiles[2]!.full_name,
        is_policy_auto_approved: false,
        feedback: "Verified business details and official URL.",
        rejection_reason: null,
        created_at: isoOffset(-10 + idx)
      });

      const jobId = `70000000-0000-0000-0000-00000000010${idx + 1}`;
      if (isPublished) {
        publicationJobs.push({
          id: jobId,
          content_item_id: itemId,
          content_revision_id: revId,
          destination_id: destinations[0]!.id,
          operation_type: "create",
          status: "published",
          priority: 100,
          approval_status: "approved",
          approved_by_user_id: profiles[1]!.id,
          approved_at: isoOffset(-9 + idx),
          claimed_by_agent_id: agents[1]!.id,
          claimed_at: isoOffset(-8 + idx),
          claim_expires_at: isoOffset(-7 + idx),
          blocked_reason: null,
          created_at: isoOffset(-9 + idx),
          updated_at: isoOffset(-8 + idx),
          completed_at: isoOffset(-8 + idx)
        });
        publicationAttempts.push({
          id: `71000000-0000-0000-0000-00000000010${idx + 1}`,
          publication_job_id: jobId,
          agent_id: agents[1]!.id,
          run_id: null,
          attempt_number: 1,
          status: "succeeded",
          started_at: isoOffset(-8 + idx),
          finished_at: isoOffset(-8 + idx),
          error_code: null,
          error_message: null,
          retryable: false,
          execution_notes: "[DEV SIMULATOR] Published business profile to Neighbourhood Voice simulator.",
          result_metadata: { simulated: true }
        });
        externalMappings.push({
          id: `72000000-0000-0000-0000-00000000010${idx + 1}`,
          content_item_id: itemId,
          destination_id: destinations[0]!.id,
          external_record_id: `nv-sim-biz-${idx + 1}`,
          external_url: `https://simulator.neighbourhoodvoice.local/business/${slug}`,
          verified_by_user_id: profiles[1]!.id,
          verified_at: isoOffset(-7 + idx),
          last_published_revision_id: revId,
          first_published_at: isoOffset(-8 + idx),
          last_published_at: isoOffset(-8 + idx),
          created_at: isoOffset(-8 + idx),
          updated_at: isoOffset(-7 + idx)
        });
      } else {
        publicationJobs.push({
          id: jobId,
          content_item_id: itemId,
          content_revision_id: revId,
          destination_id: destinations[0]!.id,
          operation_type: "create",
          status: "queued",
          priority: 100,
          approval_status: "approved",
          approved_by_user_id: profiles[1]!.id,
          approved_at: isoOffset(-5),
          claimed_by_agent_id: null,
          claimed_at: null,
          claim_expires_at: null,
          blocked_reason: null,
          created_at: isoOffset(-5),
          updated_at: isoOffset(-5),
          completed_at: null
        });
      }
    } else if (status === "changes_requested") {
      reviews.push({
        id: `63000000-0000-0000-0000-00000000010${idx + 1}`,
        content_item_id: itemId,
        content_revision_id: revId,
        decision: "changes_requested",
        reviewer_user_id: profiles[2]!.id,
        reviewer_name: profiles[2]!.full_name,
        is_policy_auto_approved: false,
        feedback: "Please confirm Sunday opening hours from the storefront or official website.",
        rejection_reason: null,
        created_at: isoOffset(-6)
      });
    } else if (status === "rejected") {
      reviews.push({
        id: `63000000-0000-0000-0000-00000000010${idx + 1}`,
        content_item_id: itemId,
        content_revision_id: revId,
        decision: "rejected",
        reviewer_user_id: profiles[2]!.id,
        reviewer_name: profiles[2]!.full_name,
        is_policy_auto_approved: false,
        feedback: null,
        rejection_reason: "Duplicate of an existing verified listing.",
        created_at: isoOffset(-6)
      });
    }
  });

  // 10 fictional events
  const eventSpecs = [
    ["Fitzroy Twilight Makers Market [Dev]", "market", "markets-fairs", "Fitzroy", "approved", 48],
    ["Bayside Acoustic Sundays [Dev]", "entertainment-event", "arts-culture", "Brighton", "approved", 72],
    ["Sourdough Starter Workshop [Dev]", "workshop", "food-drink", "Carlton", "submitted", 96],
    ["Inner North Bike Maintenance Clinic [Dev]", "educational-event", "local-business", "Brunswick", "submitted", 120],
    ["Williamstown Harbour Book Fair [Dev]", "festival", "arts-culture", "Williamstown", "under_review", 144],
    ["Community Garden Composting Day [Dev]", "community-event", "family-kids", "Kew", "approved", 168],
    ["Local Founders Coffee Networking [Dev]", "networking-event", "local-business", "Richmond", "changes_requested", 192],
    ["Charity Fun Run by the Bay [Dev]", "charity-event", "health-wellness", "St Kilda", "approved", 216],
    ["Spring Ceramicists Exhibition [Dev]", "exhibition", "arts-culture", "Fitzroy", "draft", 240],
    ["Past Winter Lantern Walk [Dev]", "community-event", "family-kids", "Carlton", "approved", -72]
  ] as const;

  eventSpecs.forEach(([title, eventType, category, locality, status, startHoursOffset], idx) => {
    const num = String(idx + 1).padStart(2, "0");
    const itemId = `60000000-0000-0000-0000-0000000002${num}`;
    const revId = `61000000-0000-0000-0000-0000000002${num}`;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    contentItems.push({
      id: itemId,
      content_type: "event",
      current_revision_id: revId,
      approved_revision_id: status === "approved" ? revId : null,
      created_by_agent_id: agents[0]!.id,
      created_by_user_id: null,
      review_status: status,
      created_at: isoOffset(-36 + idx),
      updated_at: isoOffset(-10 + idx),
      archived_at: null
    });

    revisions.push({
      id: revId,
      content_item_id: itemId,
      revision_number: 1,
      submitted_by_agent_id: agents[0]!.id,
      submitted_by_user_id: null,
      run_id: null,
      submission_notes: `[DEV FIXTURE] Event discovered by MUSE-W01.`,
      validation_warnings: [],
      duplicate_warnings: [],
      event_data: {
        title,
        slug,
        event_type_slug: eventType,
        category_slug: category,
        tags: [locality.toLowerCase(), eventType],
        short_description: `Fictional development event fixture in ${locality}.`,
        full_description: `${title} is a sample local event fixture for testing review and publication eligibility.`,
        highlights: ["Local community gathering", "Accessible venue"],
        intended_audience: "Local residents",
        starts_at: isoOffset(startHoursOffset),
        ends_at: isoOffset(startHoursOffset + 4),
        timezone: "Australia/Melbourne",
        all_day: false,
        registration_deadline: null,
        recurrence_info: null,
        venue_name: `${locality} Town Hall`,
        address_line: `${20 + idx} Civic Parade`,
        locality,
        city: "Melbourne",
        state_region: "VIC",
        postal_code: `30${num}`,
        country: "Australia",
        latitude: -37.8 + idx * 0.01,
        longitude: 144.95 + idx * 0.01,
        is_online: false,
        online_event_url: null,
        organizer_name: `${locality} Community Group`,
        related_business_id: idx < 3 ? bizIds[idx]! : null,
        organizer_contact: "events@example.com",
        organizer_website: `https://example.com/events/${slug}`,
        is_free: idx % 2 === 0,
        ticket_price: idx % 2 === 0 ? null : 25,
        currency: "AUD",
        registration_url: `https://example.com/events/${slug}/register`,
        booking_info: idx % 2 === 0 ? "Free entry, no booking required." : "Tickets online.",
        featured_media_id: null,
        additional_media_ids: [],
        research_notes: "Verified event date and venue.",
        verified_at: isoOffset(-12)
      },
      sources: [
        {
          id: `62000000-0000-0000-0000-0000000002${num}`,
          content_revision_id: revId,
          source_url: `https://example.com/events/${slug}`,
          source_title: `${title} Announcement`,
          source_type: "official_website",
          publisher_name: `${locality} Community Group`,
          accessed_at: isoOffset(-12),
          published_at: null,
          verification_status: status === "approved" ? "human_verified" : "agent_reported",
          verification_notes: null,
          created_at: isoOffset(-36 + idx)
        }
      ],
      media: [],
      created_at: isoOffset(-36 + idx)
    });

    if (status === "approved" && startHoursOffset > 0) {
      const jobId = `70000000-0000-0000-0000-0000000002${num}`;
      const isPublished = idx === 0;
      const isFailed = idx === 1;
      publicationJobs.push({
        id: jobId,
        content_item_id: itemId,
        content_revision_id: revId,
        destination_id: destinations[0]!.id,
        operation_type: "create",
        status: isPublished ? "published" : isFailed ? "failed" : "queued",
        priority: 100,
        approval_status: idx === 5 ? "pending" : "approved",
        approved_by_user_id: idx === 5 ? null : profiles[1]!.id,
        approved_at: idx === 5 ? null : isoOffset(-4),
        claimed_by_agent_id: isPublished || isFailed ? agents[1]!.id : null,
        claimed_at: isPublished || isFailed ? isoOffset(-3) : null,
        claim_expires_at: null,
        blocked_reason: null,
        created_at: isoOffset(-4),
        updated_at: isoOffset(-2),
        completed_at: isPublished ? isoOffset(-2) : null
      });

      if (isPublished) {
        externalMappings.push({
          id: `72000000-0000-0000-0000-0000000002${num}`,
          content_item_id: itemId,
          destination_id: destinations[0]!.id,
          external_record_id: "nv-sim-evt-1",
          external_url: `https://simulator.neighbourhoodvoice.local/events/${slug}`,
          verified_by_user_id: null,
          verified_at: null,
          last_published_revision_id: revId,
          first_published_at: isoOffset(-2),
          last_published_at: isoOffset(-2),
          created_at: isoOffset(-2),
          updated_at: isoOffset(-2)
        });
      }

      if (isFailed) {
        publicationAttempts.push({
          id: `71000000-0000-0000-0000-0000000002${num}`,
          publication_job_id: jobId,
          agent_id: agents[1]!.id,
          run_id: null,
          attempt_number: 1,
          status: "failed",
          started_at: isoOffset(-3),
          finished_at: isoOffset(-3),
          error_code: "DESTINATION_TIMEOUT",
          error_message: "Simulated destination timeout during test.",
          retryable: true,
          execution_notes: "Safe to retry after checking destination.",
          result_metadata: { simulated: true }
        });
      }
    }
  });

  // 15 fictional offers across businesses
  for (let i = 0; i < 15; i++) {
    const num = String(i + 1).padStart(2, "0");
    const itemId = `60000000-0000-0000-0000-0000000003${num}`;
    const revId = `61000000-0000-0000-0000-0000000003${num}`;
    const bizIdx = i % 5; // across first 5 businesses (0,1 are published; 2 is approved but unpublished; 3,4 are unapproved)
    const bizItemId = bizIds[bizIdx]!;
    const isExpired = i === 14;
    const status = i < 6 ? "approved" : i < 11 ? "submitted" : i < 13 ? "under_review" : i === 13 ? "changes_requested" : "approved";
    const title = `Local Offer #${i + 1} [Dev]`;
    const slug = `local-offer-${i + 1}-dev`;

    contentItems.push({
      id: itemId,
      content_type: "offer",
      current_revision_id: revId,
      approved_revision_id: status === "approved" ? revId : null,
      created_by_agent_id: agents[0]!.id,
      created_by_user_id: null,
      review_status: status,
      created_at: isoOffset(-30 + i),
      updated_at: isoOffset(-5 + i),
      archived_at: null
    });

    revisions.push({
      id: revId,
      content_item_id: itemId,
      revision_number: 1,
      submitted_by_agent_id: agents[0]!.id,
      submitted_by_user_id: null,
      run_id: null,
      submission_notes: `[DEV FIXTURE] Promotional offer #${i + 1}.`,
      validation_warnings: [],
      duplicate_warnings: [],
      offer_data: {
        business_content_item_id: bizItemId,
        title,
        slug,
        offer_type_slug: i % 2 === 0 ? "percentage-discount" : "bundle-deal",
        category_slug: "hospitality",
        short_description: `20% off selected items for Neighbourhood Voice readers.`,
        full_description: `Sample offer fixture #${i + 1} linked to business ${bizIdx + 1}.`,
        discount_type: "percentage",
        discount_value: 20,
        original_price: 50,
        offer_price: 40,
        currency: "AUD",
        promo_code: `NVDEV${i + 1}`,
        terms_and_conditions: "Valid for in-store redemption. One per customer.",
        redemption_instructions: "Show code at counter.",
        starts_at: isoOffset(-120),
        expires_at: isExpired ? isoOffset(-24) : isoOffset(240 + i * 24),
        valid_days_hours: "Mon-Fri 9am-4pm",
        availability_notes: null,
        featured_media_id: null,
        supporting_media_ids: [],
        redemption_url: `https://example.com/offers/${slug}`,
        original_offer_url: `https://example.com/offers/${slug}`,
        business_website: `https://example.com/biz-${bizIdx + 1}`,
        research_notes: "Verified from business promotion page.",
        verified_at: isoOffset(-10)
      },
      sources: [
        {
          id: `62000000-0000-0000-0000-0000000003${num}`,
          content_revision_id: revId,
          source_url: `https://example.com/offers/${slug}`,
          source_title: `${title} Promo Page`,
          source_type: "official_website",
          publisher_name: "Example Business",
          accessed_at: isoOffset(-10),
          published_at: null,
          verification_status: status === "approved" ? "human_verified" : "agent_reported",
          verification_notes: null,
          created_at: isoOffset(-30 + i)
        }
      ],
      media: [],
      created_at: isoOffset(-30 + i)
    });

    if (status === "approved" && !isExpired) {
      const blockedByBiz = bizIdx === 2 || bizIdx > 2;
      publicationJobs.push({
        id: `70000000-0000-0000-0000-0000000003${num}`,
        content_item_id: itemId,
        content_revision_id: revId,
        destination_id: destinations[0]!.id,
        operation_type: "create",
        status: "queued",
        priority: 100,
        approval_status: "approved",
        approved_by_user_id: profiles[1]!.id,
        approved_at: isoOffset(-3),
        claimed_by_agent_id: null,
        claimed_at: null,
        claim_expires_at: null,
        blocked_reason: blockedByBiz ? "Waiting for associated business to be published and receive an external_record_id." : null,
        created_at: isoOffset(-3),
        updated_at: isoOffset(-3),
        completed_at: null
      });
    }
  }

  const runs: AgentRunRecord[] = [
    {
      id: "80000000-0000-0000-0000-000000000001",
      agent_id: agents[0]!.id,
      workflow_id: workflows[0]!.id,
      task_reference: "DEV-SEED-RUN-01",
      instructions_summary: "Initial Melbourne inner-north research sweep",
      status: "completed",
      records_created: 33,
      records_updated: 0,
      publication_results: [],
      error_message: null,
      started_at: isoOffset(-48),
      completed_at: isoOffset(-47),
      created_at: isoOffset(-48),
      updated_at: isoOffset(-47)
    }
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: "90000000-0000-0000-0000-000000000001",
      actor_type: "agent",
      actor_id: agents[0]!.id,
      actor_label: "MUSE-W01",
      action: "content.submitted",
      resource_type: "event",
      resource_id: contentItems[8]!.id,
      workflow_id: workflows[0]!.id,
      before_data: null,
      after_data: { review_status: "approved" },
      metadata: { seeded: true },
      request_id: "seed-req-1",
      created_at: isoOffset(-12)
    },
    {
      id: "90000000-0000-0000-0000-000000000002",
      actor_type: "human",
      actor_id: profiles[2]!.id,
      actor_label: profiles[2]!.full_name,
      action: "content.approved",
      resource_type: "business",
      resource_id: bizIds[0]!,
      workflow_id: workflows[0]!.id,
      before_data: { review_status: "submitted" },
      after_data: { review_status: "approved" },
      metadata: { seeded: true },
      request_id: "seed-req-2",
      created_at: isoOffset(-10)
    }
  ];

  const notifications: NotificationRecord[] = [
    {
      id: "95000000-0000-0000-0000-000000000001",
      recipient_user_id: profiles[2]!.id,
      notification_type: "submission_awaiting_review",
      title: "New submissions awaiting review",
      message: "MUSE-W01 submitted new events, businesses, and offers for human review.",
      resource_type: "review_queue",
      resource_id: null,
      action_url: "/reviews",
      read_at: null,
      email_status: "skipped",
      created_at: isoOffset(-4)
    },
    {
      id: "95000000-0000-0000-0000-000000000002",
      recipient_user_id: profiles[1]!.id,
      notification_type: "publication_failed",
      title: "Publication attempt failed",
      message: "Bayside Acoustic Sundays [Dev] failed with DESTINATION_TIMEOUT.",
      resource_type: "publication_job",
      resource_id: "70000000-0000-0000-0000-000000000202",
      action_url: "/publishing",
      read_at: null,
      email_status: "skipped",
      created_at: isoOffset(-3)
    }
  ];

  return {
    roles,
    profiles,
    workflows,
    approvalPolicies,
    agents,
    destinations,
    eventTypes,
    eventCategories,
    businessCategories,
    offerTypes,
    contentItems,
    revisions,
    reviews,
    publicationJobs,
    publicationAttempts,
    externalMappings,
    runs,
    auditLogs,
    notifications
  };
}
