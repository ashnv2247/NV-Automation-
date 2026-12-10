# Architecture & Operations Guide

## 1. Core Principle

**External AI agents execute work. The central platform manages work.**

- Muse agents (`MUSE-W01`, `MUSE-W04B`) are treated as specialized external digital employees authenticating with scoped machine credentials (`Authorization: Bearer <agent_api_key>`).
- The platform never performs autonomous research, LLM calls, content generation, or scheduled task dispatching in Phase 1.
- All communication between agents happens indirectly through centralized operational records.

## 2. Modular Monolith Structure

- `src/app/api/v1/*`: Versioned REST API for external agents (Zod-validated, idempotent, rate-limited, OpenAPI-documented).
- `src/app/api/ops/*`: Authenticated human dashboard API routes.
- `src/modules/*`: Domain services (`auth`, `permissions`, `agents`, `workflows`, `content`, `approvals`, `media`, `publishing`, `audit`, `notifications`).
- `supabase/migrations/*`: PostgreSQL schema, atomic claim function, and Row Level Security policies.

## 3. Environment & Deployment

1. Copy `.env.example` to `.env.local` and configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and optionally `RESEND_API_KEY`.
2. Apply migrations in `supabase/migrations/0001_core_identity_and_workflows.sql`, `0002_w01_content_domain.sql`, and `0003_w04b_publishing_and_rls.sql`.
3. For local development only, run `supabase/seed.sql` (never run dev seed data in production).
4. Create the initial Super Admin user via Supabase Auth and insert their profile in `public.profiles` with `role_id = '10000000-0000-0000-0000-000000000001'`.
5. Run `pnpm build && pnpm start`.
