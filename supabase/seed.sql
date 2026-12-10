-- ============================================================================
-- Development Seed Data (CLEARLY FICTIONAL DEVELOPMENT FIXTURES)
-- Do NOT run this seed against a production database.
-- No real passwords or API credentials are included.
-- ============================================================================

-- 1. Roles
insert into public.roles (id, name, display_name, description) values
  ('10000000-0000-0000-0000-000000000001', 'super_admin', 'Super Admin', 'Full platform administration, agent credentials, and settings'),
  ('10000000-0000-0000-0000-000000000002', 'operations_manager', 'Operations Manager', 'Manages workflows, records, and publication operations'),
  ('10000000-0000-0000-0000-000000000003', 'reviewer', 'Reviewer', 'Reviews, approves, rejects, and requests changes on submissions'),
  ('10000000-0000-0000-0000-000000000004', 'viewer', 'Viewer', 'Read-only access to operational records and dashboards')
on conflict (name) do nothing;

-- 2. Permissions (26 granular permissions)
insert into public.permissions (id, permission_key, description) values
  ('20000000-0000-0000-0000-000000000001', 'events.read', 'Read events'),
  ('20000000-0000-0000-0000-000000000002', 'events.create', 'Create event submissions'),
  ('20000000-0000-0000-0000-000000000003', 'events.update', 'Update eligible event submissions'),
  ('20000000-0000-0000-0000-000000000004', 'events.review', 'Review and approve/reject events'),
  ('20000000-0000-0000-0000-000000000005', 'events.archive', 'Archive events'),
  ('20000000-0000-0000-0000-000000000006', 'businesses.read', 'Read business profiles'),
  ('20000000-0000-0000-0000-000000000007', 'businesses.create', 'Create business profile submissions'),
  ('20000000-0000-0000-0000-000000000008', 'businesses.update', 'Update eligible business profiles'),
  ('20000000-0000-0000-0000-000000000009', 'businesses.review', 'Review and approve/reject business profiles'),
  ('20000000-0000-0000-0000-000000000010', 'businesses.archive', 'Archive business profiles'),
  ('20000000-0000-0000-0000-000000000011', 'offers.read', 'Read business offers'),
  ('20000000-0000-0000-0000-000000000012', 'offers.create', 'Create offer submissions'),
  ('20000000-0000-0000-0000-000000000013', 'offers.update', 'Update eligible offers'),
  ('20000000-0000-0000-0000-000000000014', 'offers.review', 'Review and approve/reject offers'),
  ('20000000-0000-0000-0000-000000000015', 'offers.archive', 'Archive offers'),
  ('20000000-0000-0000-0000-000000000016', 'media.read', 'Read authorized media assets'),
  ('20000000-0000-0000-0000-000000000017', 'media.upload', 'Upload supporting media assets'),
  ('20000000-0000-0000-0000-000000000018', 'publications.read', 'Read eligible publication jobs'),
  ('20000000-0000-0000-0000-000000000019', 'publications.claim', 'Claim publication jobs'),
  ('20000000-0000-0000-0000-000000000020', 'publications.report', 'Report publication outcomes and external mappings'),
  ('20000000-0000-0000-0000-000000000021', 'publications.retry', 'Retry or reconcile publication jobs'),
  ('20000000-0000-0000-0000-000000000022', 'agents.read', 'Read agent identities and activity'),
  ('20000000-0000-0000-0000-000000000023', 'agents.manage', 'Register agents and manage credentials'),
  ('20000000-0000-0000-0000-000000000024', 'workflows.read', 'Read workflow configuration'),
  ('20000000-0000-0000-0000-000000000025', 'workflows.configure', 'Configure workflows and approval policies'),
  ('20000000-0000-0000-0000-000000000026', 'audit.read', 'Read audit logs'),
  ('20000000-0000-0000-0000-000000000027', 'settings.manage', 'Manage platform settings and users')
on conflict (permission_key) do nothing;

-- Role -> Permission assignments
insert into public.role_permissions (role_id, permission_id)
select '10000000-0000-0000-0000-000000000001', id from public.permissions
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select '10000000-0000-0000-0000-000000000002', id from public.permissions
where permission_key not in ('settings.manage', 'agents.manage')
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select '10000000-0000-0000-0000-000000000003', id from public.permissions
where permission_key in (
  'events.read', 'events.review',
  'businesses.read', 'businesses.review',
  'offers.read', 'offers.review',
  'media.read', 'publications.read', 'agents.read', 'workflows.read', 'audit.read'
)
on conflict do nothing;

insert into public.role_permissions (role_id, permission_id)
select '10000000-0000-0000-0000-000000000004', id from public.permissions
where permission_key in (
  'events.read', 'businesses.read', 'offers.read',
  'media.read', 'publications.read', 'agents.read', 'workflows.read'
)
on conflict do nothing;

-- 3. Workflows (Seed ONLY W01 and W04B)
insert into public.workflows (id, workflow_code, name, description, enabled, configuration) values
  ('30000000-0000-0000-0000-000000000001', 'W01', 'Research, Data Submission, Selection and Approval',
   'External research agents submit structured events, business profiles, and offers for human review.',
   true, '{"timezone":"Australia/Melbourne","batch_max_items":50}'::jsonb),
  ('30000000-0000-0000-0000-000000000002', 'W04B', 'Neighbourhood Voice Website Publishing',
   'Authorized publishing agents claim approved jobs and publish content to the Neighbourhood Voice website.',
   true, '{"destination":"neighbourhood_voice_website","claim_lease_seconds":300}'::jsonb)
on conflict (workflow_code) do nothing;

insert into public.workflow_approval_policies (workflow_id, content_type, approval_required, separate_publication_approval, required_reviewer_role) values
  ('30000000-0000-0000-0000-000000000001', 'event', true, true, 'reviewer'),
  ('30000000-0000-0000-0000-000000000001', 'business', true, true, 'reviewer'),
  ('30000000-0000-0000-0000-000000000001', 'offer', true, true, 'reviewer')
on conflict (workflow_id, content_type) do nothing;

-- 4. Agents (MUSE-W01 and MUSE-W04B)
insert into public.agents (id, agent_code, name, description, provider, workflow_id, status) values
  ('40000000-0000-0000-0000-000000000001', 'MUSE-W01', 'Content Research Agent',
   'Discovers and submits local events, business profiles, and offers with source references.',
   'Muse', '30000000-0000-0000-0000-000000000001', 'active'),
  ('40000000-0000-0000-0000-000000000002', 'MUSE-W04B', 'Website Publishing Agent',
   'Claims approved publication jobs and publishes content to Neighbourhood Voice.',
   'Muse', '30000000-0000-0000-0000-000000000002', 'active')
on conflict (agent_code) do nothing;

-- Agent Permissions
insert into public.agent_permissions (agent_id, permission_id)
select '40000000-0000-0000-0000-000000000001', id from public.permissions
where permission_key in (
  'events.read', 'events.create', 'events.update',
  'businesses.read', 'businesses.create', 'businesses.update',
  'offers.read', 'offers.create', 'offers.update',
  'media.read', 'media.upload'
)
on conflict do nothing;

insert into public.agent_permissions (agent_id, permission_id)
select '40000000-0000-0000-0000-000000000002', id from public.permissions
where permission_key in (
  'events.read', 'businesses.read', 'offers.read', 'media.read',
  'publications.read', 'publications.claim', 'publications.report'
)
on conflict do nothing;

-- 5. Lookup Tables
insert into public.event_types (slug, name, sort_order) values
  ('community-event', 'Community Event', 10),
  ('business-event', 'Business Event', 20),
  ('workshop', 'Workshop', 30),
  ('festival', 'Festival', 40),
  ('market', 'Market', 50),
  ('exhibition', 'Exhibition', 60),
  ('networking-event', 'Networking Event', 70),
  ('educational-event', 'Educational Event', 80),
  ('charity-event', 'Charity Event', 90),
  ('entertainment-event', 'Entertainment Event', 100)
on conflict (slug) do nothing;

insert into public.event_categories (slug, name, sort_order) values
  ('arts-culture', 'Arts & Culture', 10),
  ('food-drink', 'Food & Drink', 20),
  ('family-kids', 'Family & Kids', 30),
  ('health-wellness', 'Health & Wellness', 40),
  ('local-business', 'Local Business', 50),
  ('markets-fairs', 'Markets & Fairs', 60)
on conflict (slug) do nothing;

insert into public.business_categories (slug, name, sort_order) values
  ('hospitality', 'Cafes & Restaurants', 10),
  ('retail', 'Local Retail', 20),
  ('health-beauty', 'Health & Beauty', 30),
  ('professional-services', 'Professional Services', 40),
  ('home-trades', 'Home & Trades', 50),
  ('fitness-recreation', 'Fitness & Recreation', 60)
on conflict (slug) do nothing;

insert into public.offer_types (slug, name, sort_order) values
  ('percentage-discount', 'Percentage Discount', 10),
  ('fixed-discount', 'Fixed Amount Off', 20),
  ('bundle-deal', 'Bundle Deal', 30),
  ('free-trial', 'Free Trial / Sample', 40),
  ('seasonal-special', 'Seasonal Special', 50)
on conflict (slug) do nothing;

-- 6. Publication Destination
insert into public.publication_destinations (id, destination_code, name, destination_type, enabled, configuration) values
  ('50000000-0000-0000-0000-000000000001', 'neighbourhood_voice_website', 'Neighbourhood Voice Website', 'website', true,
   '{"mode":"simulator_or_agent","requires_business_external_id_for_offers":true}'::jsonb)
on conflict (destination_code) do nothing;
