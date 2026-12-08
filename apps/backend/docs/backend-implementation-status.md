# Backend Implementation Status

> Progress tracker. Update in the **same pull request** as the work.
>
> Status values: `NOT STARTED` · `IN PROGRESS` · `BLOCKED (<question id>)` · `DONE`
> Columns: **Database** (Prisma models + migrations + constraints) · **Module** (Nest module wiring, public `index.ts`) · **Service** (use cases, policies, transactions) · **Controller** (endpoints + DTOs + guards) · **Tests** (unit + integration + authz negative) · **Documentation** (OpenAPI + docs updated)
>
> Last updated: 2026-10-11 · Build order is now [execution-plan.md](execution-plan.md) v2.2 (phases 0–9). Operation-level progress per surface is generated in [gap-report.md](gap-report.md). The module trees below were written before Stages 1–3 were built and are refreshed as each phase lands.

## Execution plan progress

| Phase | Scope | State |
|---|---|---|
| Stages 1–3 | Project, database and platform foundation (audit, outbox, jobs, storage port) | DONE |
| 0 · Structure | Two surfaces (`src/surfaces/app`, `src/surfaces/admin`), `GET /ping` on both, `GET /api/app/v1/meta/app-version`, two Swagger pages, boot-time route check, surface boundary rules, `contracts/` with `x-phase`, contract check, coverage, gap report, oasdiff job, admin client types, error-code catalog | DONE (2026-10-11) |
| 1A · Shared foundations (hosting-independent) | Actor, surface auth + permission guards, permission matrix, i18n, page types, idempotency, `@AuditRead` + admin-write audit check, settings (`GET/PUT /api/admin/v1/settings`), CodeQL, Dependabot, squawk, drift test, ASVS checklist, DB session in UTC | DONE (merged, PR to `main`) |
| 1B · Taxonomy | `locations`, `skills`, `industries`, `taxonomy_labels`; `GET/PUT /api/admin/v1/taxonomy/{kind}`, `GET /api/app/v1/meta/taxonomy`; seeds | DONE (merged, PR #15) |
| 1B · Shared foundations (rest) | Uploads + virus scan (TQ-10), observability, environments, backups, image scan, load tests, PDPL retention + breach runbook | BLOCKED (TQ-10; hosting deferred) |
| 2A · Staff identity | Google Workspace OIDC sign-in, staff accounts and invites, cookie sessions + CSRF, `/me`, `/roles`, `/team`, `LAST_SUPER_ADMIN`, seeded Super admin, permission-matrix e2e | DONE (merged, PR #13) |
| 2B · Member identity, activity | Supabase Auth behind `/auth/*` (email + password, phone code with a dev SMS sender until TQ-04), refresh, logout, password reset, `GET /api/app/v1/me`, `users` + `companies` (company created at registration), app actor resolver, activity tracking, cross-surface and direct-DB-access tests; `contracts/phase.json` = 2 | DONE (merged, PR #16) |
| 2C · Notification delivery | `notifications`, `notification_deliveries`, `notification_preferences`, `member_devices`; catalog with bilingual templates; FCM HTTP v1 adapter + fake; email port (dev sender until TQ-30); quiet hours (`common/time/quiet-hours.ts`); `notifications.deliver` job with retries; first type `account.password_changed` from `user.password.changed`; worker now runs identity and notifications | DONE (merged, PR #20) |
| 3a · Profiles and directories | `profiles`, `profile_experiences`, company profile, `company_follows`, `company_projects`, `company_profile_views`; `/me/profile`, `/me/experience*`, `/me/projects*`, `/me/skills`, `/companies*`, `/professionals*`, `/company*`; `profile_projects`, `profile_skills`; `AppAccountGuard`; ICU A–Z sort and normalised trigram search; `contracts/phase.json` = 3a | DONE (merged, PRs #21 and #22; experience and connection removal on branch `profile-experience-no-connections`) |
| 3b · Verification requests and feeds | `verification_requests`, `verification_documents` (type sniffing, 10 MB, scan via `MALWARE_SCANNER`, private bucket, audited signed URLs), `/me/verification*`; `/me/notifications*`; admin bell `GET /notifications` with `staff_notifications`; `contracts/phase.json` = 3b. Scanner is a dev stand-in until TQ-10 (503 in staging and production) | IN PROGRESS (branch `phase-3b-notification-feeds`) |
| 4A · Verification decisions, users, notes | Decision state machine (only path to verified), `verification_decisions`, `due_at` (3 working days), member decision notifications; admin `/verification-requests*`, `/users*` (masked contact, suspend, reset link, remove verification, bulk suspend via the worker), `/{subject}/{id}/notes`; `backoffice` module | DONE (merged, PR #25) |
| 4B · Companies, claims, moderation | Admin `/companies*` (featured via `featured.policy.ts`), `/claims*`, `/moderation/cases*`; `moderation` module; content removal by the owning module; `contracts/phase.json` = 4 | DONE (merged, PR #26) |
| 7 · Content lane (news) | `content` module: `articles`, `article_likes`, `article_saves`, `article_comments`; HTML allow-list sanitiser and app body blocks; state machine DRAFT → SCHEDULED / PUBLISHED → UNPUBLISHED; `article.publish` job (every minute); `TRANSLATION_MISSING`, `ENGAGEMENT_NOT_ALLOWED`; app `/news*` (10 ops), admin `/articles*` (8 ops) with the pre-publish checklist in `backoffice`. Support, broadcasts and imports (16 admin ops) are the rest of Phase 7 | DONE (merged, PRs #27 and #29) |
| 5A · Opportunities: listings and review | `opportunities` module: `opportunities` (revision kept on the row, P2), `opportunity_reviews`; state machines for listings and revisions; type rules (BQ-80 JOB needs a verified company, BQ-81 PROJECT is a listing, BQ-83 supplier requests need a verified company); automated checks on submit (contact details, fees, hours, pay) with auto-flag into a moderation case; review SLA (`due_soon` / `overdue`); jobs `opportunity.autoclose` and `opportunity.sla`; company notifications and the review bell; app `/opportunities*`, `/companies/{id}/opportunities`, `/company/opportunities*`; admin `/opportunities*`, `/companies/{id}/opportunities` | DONE (PR #30) |
| 5B · Opportunities: applications | `applications` (applicant, listing, experience and project snapshots; one non-withdrawn application per member and listing, a partial unique index); `application-status.policy.ts` (company moves one step at a time, reject from any active status, only the owning Company Account with `REVIEW_APPLICANTS`); eligibility `NOT_ELIGIBLE` + `reason` (COMPANY_FACING, CLOSED, STUDENTS_ONLY); `ALREADY_APPLIED`; contact details released from CONTACT as the applicant shares them; applicant notification on every status change (`application_update`); app `/me/applications*`, `/company/applicants*`, `/company/opportunities/{id}/applicants`, `my_application`, applicant counts and stats; admin `/applications`, `/users/{id}/applications` (read-only); Discover `/opportunities` now individuals only (contract §2) | DONE (PR #31) |
| 5C · Opportunities: supplier responses | `supplier_responses` (one per responding company and request; message, free-text price and setup time, project snapshots); `supplier-response.policy.ts` (buyer moves one step at a time, reject from any open status, selecting rejects the other open responses and closes the request in one transaction); `NOT_ELIGIBLE` + `reason` (NOT_SUPPLIER_REQUEST, OWN_REQUEST, NOT_INVITED, CLOSED), `ALREADY_RESPONDED`; price shown only to buyer and responder; app `/company/supplier-requests/invited`, `/{id}`, `/{id}/responses`, `/company/supplier-responses*`, `CompanyStats.supplier_invites`; admin `/supplier-requests` (KPIs, OPEN/AWARDED/CLOSED) and `/{id}/responses` (read-only, no prices); notifications to buyer and responder. Also: followers notified of new listings (BQ-92 b) | DONE (PRs #31, #32) |
| 6A · Points ledger | `engagement` module: `point_ledger` (append-only: revoked UPDATE/DELETE/TRUNCATE and the `raise_immutable()` trigger; one entry per `idempotency_key`), `point_balances` (updated under a row lock with each entry; nightly `points.reconcile`), `earning_rules` (BQ-77 seed; registration locked at 0, `RULE_LOCKED`); levels from lifetime earned points (BQ-76); manual adjustments (Support: add only, 500 per member per Riyadh month, `MONTHLY_CAP_REACHED`); "profile completed" +50 once; app `/me/points*` (`PointsActivity.ADJUSTMENT` added); admin `/points/ledger`, `/points/adjustments`, `/earning-rules*`, `/users/{id}/points`; "you earned points" notification with `points_delta` | IN PROGRESS (branch `phase-6-events-points`) |
| 6B · Events | `events` module: `events` (bilingual, capacity, attendance points from the rule or per event), `event_registrations` (QR pass `BOH-XXXX-XXXX`, no points), `event_check_ins` (one per pass per Riyadh day), `event_unmatched_scans`; registration idempotent, `EVENT_FULL`; check-ins verify attendance; award points once per member and event through engagement; jobs `event.reminder` and `event.complete` (NO_SHOW); app `/events*`, `/discover/counts`; admin `/events*`, attendance, check-ins, award points, `/users/{id}/events`; event types CONCERT, FESTIVAL, MEETUP added to the app | IN PROGRESS (branch `phase-6-events-points`) |
| 6C · Rewards | `engagement`: `rewards` (one model for app and admin, decided 2026-12-08: the app's categories and kinds, bilingual title and description, `available`, optional `stock` and `required_level`) and `redemptions` (code `BOH-XXXX-XXXX`, the matching negative `REWARD_REDEMPTION` entry, PENDING_FULFILMENT → FULFILLED); redeeming locks the reward and the balance (`REWARD_UNAVAILABLE`, `LEVEL_TOO_LOW`, `OUT_OF_STOCK`, `INSUFFICIENT_POINTS`, all 409); `next_benefit_at` from the catalog; app `/rewards*`; admin `/rewards*` (KPIs), `/redemptions*` | IN PROGRESS (branch `m10-rewards`) |
| 7 (rest) – 9 | See execution-plan.md | NOT STARTED |

---

## Summary

| Phase | Modules | Done | In progress | Not started |
|---|---|---|---|---|
| Foundation | 4 | 0 | 0 | 4 |
| Phase 1 | 16 | 0 | 0 | 16 |
| Phase 2 | 4 (billing, entitlements ⏸ deferred) | 0 | 0 | 4 |
| Phase 3 | 2 | 0 | 0 | 2 |
| Phase 4 | 2 (institutional on hold, BQ-51) | 0 | 0 | 2 |

---

## Foundation

```text
Project foundation (Stage 1)
├── Scaffold & config        NOT STARTED
├── Error format & envelope  NOT STARTED
├── Logging & tracing        NOT STARTED
├── OpenAPI                  NOT STARTED
├── CI pipeline              NOT STARTED
└── Documentation            NOT STARTED

Database foundation (Stage 2)
├── Prisma setup             NOT STARTED
├── app schema & roles       NOT STARTED
├── Extensions & functions   NOT STARTED
├── TransactionRunner        NOT STARTED
├── Test DB harness          NOT STARTED
└── Documentation            NOT STARTED

Platform: audit (Stage 3)
├── Database                 NOT STARTED
├── Module                   NOT STARTED
├── Service                  NOT STARTED
├── Controller               NOT STARTED
├── Tests                    NOT STARTED
└── Documentation            NOT STARTED

Platform: outbox & jobs (Stage 3)
├── Database                 NOT STARTED
├── Module                   NOT STARTED
├── Dispatcher / worker      NOT STARTED
├── Tests                    NOT STARTED
└── Documentation            NOT STARTED
```

---

## Phase 1: Core & company directory

```text
Identity
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Access (staff roles, Company Account guard, Individual memberships, invitations)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Profiles (incl. onboarding)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Taxonomy
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Media & documents
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Organizations (incl. approvals, claims, verification signals, ownership transfer, merges, corrections)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Company projects / portfolio
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Verification
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Search & public directory
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Content
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Moderation (abuse reports, appeals)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Notifications
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Audit (module-level features beyond the platform logger)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Analytics
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Imports
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Admin dashboard
├── Database       NOT STARTED   (no tables)
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED
```

### Phase 1 critical journeys (§20.2)

| Journey | Status |
|---|---|
| Registration & verification cannot be bypassed; no easy duplicate accounts | NOT STARTED |
| Company claim: no ownership transfer without evidence and correct review | NOT STARTED |
| Edit & publish company: correct version shown, no restricted-field leakage | NOT STARTED |

---

## Phase 2: Membership, points, events

```text
Entitlements (⏸ DEFERRED — future monetization, rules §11)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Billing (⏸ DEFERRED — future monetization, rules §11)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Engagement (points, levels, badges, visibility)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Events
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED
```

| Critical journey (§20.2) | Status |
|---|---|
| Payment & renewal: no double subscription, correct invoice | ⏸ DEFERRED (rules §11) |
| Points: once only, explainable, reversible | NOT STARTED |
| Attendance: no points for booking without attendance | NOT STARTED |

---

## Phase 3: Professionals & opportunities

```text
Talent
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Opportunities (unified model, applications, supplier responses)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED
```

---

## Phase 4: Intelligence & institutional

```text
Intelligence
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED

Institutional (ON HOLD — BQ-51)
├── Database       NOT STARTED
├── Module         NOT STARTED
├── Service        NOT STARTED
├── Controller     NOT STARTED
├── Tests          NOT STARTED
└── Documentation  NOT STARTED
```

| Critical journey (§20.2) | Status |
|---|---|
| Comparison: no confidential data or small samples | NOT STARTED |
| Institution export: permission, purpose, watermark and log correct | NOT STARTED |

---

## Phase 5: Observatory & partner API

```text
Observatory      NOT STARTED (not designed — RG-19)
Partner API      NOT STARTED (not designed — RG-19)
```

---

## Blocking questions tracker

| Question | Blocks | Status |
|---|---|---|
| BQ-01 clients | Stage 1 | ✅ RESOLVED — web + Flutter mobile, one API |
| BQ-30 authentication method | Stage 4 | ✅ RESOLVED — OTP + password |
| BQ-03 / BQ-04 / BQ-05 / BQ-49 memberships and owners | Stage 8 | ✅ RESOLVED — many memberships, one owner per company, owner creates, admin approves, several companies per owner |
| BQ-06 organization types | Stage 8 | ✅ RESOLVED — every organization is a company |
| BQ-46 / BQ-47 / BQ-48 approval and verification | Stage 10 | ✅ RESOLVED — separate; independent signals; human reviewers only |
| BQ-07 / BQ-08 verified professional, rewards | Phase 2 | ✅ RESOLVED — verification independent of levels; points are not a currency |
| TQ-01 / TQ-02 auth integration (client-direct vs facade) | Stage 4 | OPEN |
| TQ-05 / TQ-06 / TQ-07 API contract | Stage 1 | OPEN |
| BQ-53 company VERIFIED rule | Stage 10, 12 | OPEN (working assumption: registration signal) |
| BQ-56 ownership transfer | Stage 10 | OPEN (admin-only transfer until decided) |
| BQ-57 approval criteria, resubmission, imports | Stage 10, 14 | OPEN |
| BQ-58 sign-in options | Stage 4 | OPEN (password sign-in only until decided) |
| BQ-51 buyer entities | Phase 1 pilot scope, Phase 4 | PARTLY RESOLVED — supplier requests are B2B between companies (rules §7) |
| BQ-59 / BQ-60 / BQ-61 rewards, account contexts, company types | Stages 4, 6–8, Phase 2 | ✅ RESOLVED 2026-09-17 |
| BQ-68 company account model | Stages 4, 6, 8 | MOSTLY RESOLVED — one Company Account per company; remaining identifier / type-change / staff questions |
| BQ-75 membership flow | Stage 8 | OPEN |
| BQ-69 / BQ-72 / BQ-73 / BQ-74 | Phases 1, 3 | ✅ RESOLVED 2026-09-17 |
| BQ-70 Companies to Watch weights and slots | Phase 1 | MOSTLY RESOLVED |
| BQ-71 Profile Highlight | Phase 2 | OPEN |
| RG-28 industries list | Stage 5 | DRAFT READY — needs business review |
| BQ-63 / BQ-64 industries, public team | Stage 8 | OPEN |
| BQ-62 … BQ-66 project, industries, team visibility, supplier requests and responses | Phases 1, 3 | ✅ RESOLVED 2026-09-17 |
| BQ-67 withdrawal rule and decision changes (transitions resolved) | Phase 3 | PARTLY RESOLVED |
| BQ-21 Phase 1 value lists | Stage 8, 11 | OPEN |
| RG-09 import format | Stage 14 | OPEN |
| RG-14 notification catalog (incl. push) | Stage 13 | OPEN |
| TQ-09 hosting platform | Stage 1 | OPEN |
| BQ-31 data residency / region | Production | OPEN |
