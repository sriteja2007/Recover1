# CampusRecover Architecture & Database Design

## System Architecture

CampusRecover separates UI components, pure domain logic, and repository adapters behind a typed `ICampusRecoverRepository` boundary so both **Demo Mode** (zero-config local browser storage) and **Connected Mode** (Supabase Auth, PostgreSQL RLS, Private Storage, Transactional RPCs) execute the same business rules.

```mermaid
flowchart TB
  UI["React 19 + Tailwind v4 + Radix UI"] --> Providers["ThemeProvider + AuthModeProvider"]
  Providers --> Domain["Shared Domain Layer (Zod Validation, Matching Engine, State Machines)"]
  Domain --> RepoIface["ICampusRecoverRepository Interface"]
  RepoIface --> DemoRepo["DemoRepository (localStorage + Fictional Campus Seed)"]
  RepoIface --> SupaRepo["SupabaseRepository (Supabase Client SDK)"]
  SupaRepo --> SupaAuth["Supabase Auth (JWT)"]
  SupaRepo --> SupaPG["PostgreSQL 15+ (RLS + Triggers + Transactional RPCs)"]
  SupaRepo --> SupaStore["Private Storage Buckets (Signed URLs)"]
```

## Database Entity-Relationship Diagram

```mermaid
erDiagram
  PROFILES ||--o{ ITEM_REPORTS : reports
  PROFILES ||--o{ CLAIMS : submits
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES ||--o{ SAVED_ITEMS : bookmarks
  PROFILES ||--o{ AUDIT_LOGS : triggers
  ITEM_REPORTS ||--o| ITEM_VERIFICATION_SECRETS : isolates
  ITEM_REPORTS ||--o{ CLAIMS : receives
  ITEM_REPORTS ||--o{ SAVED_ITEMS : saved_in
  CLAIMS ||--o{ NOTIFICATIONS : references

  PROFILES {
    uuid id PK
    text full_name
    text display_name
    text campus_email UK
    text department
    user_role role
    text avatar_initials
    timestamptz created_at
  }

  ITEM_REPORTS {
    uuid id PK
    report_kind kind
    text title
    text category
    text color
    text brand
    text description
    text campus_zone
    text area_hint
    date event_date
    item_status status
    uuid reporter_id FK
    text image_path
    boolean is_hidden_by_moderation
  }

  ITEM_VERIFICATION_SECRETS {
    uuid item_id PK
    uuid reporter_id FK
    text verification_prompt
  }

  CLAIMS {
    uuid id PK
    uuid item_id FK
    uuid matched_report_id FK
    uuid claimant_id FK
    claim_status status
    text ownership_statement
    text identifying_details
    text evidence_image_path
    text handover_code
    uuid staff_reviewer_id FK
  }

  NOTIFICATIONS {
    uuid id PK
    uuid user_id FK
    text title
    text message
    text kind
    boolean is_read
  }

  AUDIT_LOGS {
    uuid id PK
    uuid actor_id FK
    text action
    text entity_type
    text entity_id
    text summary
  }
```

## Matching Engine Weights (100-Point Scale)

| Factor | Max Points | Scoring Logic |
| --- | ---: | --- |
| Category | 25 | Exact match = 25; related category pair = 8 |
| Color | 15 | Exact match = 15; compatible tone = 6 |
| Brand / Model | 15 | Exact normalized match = 15; substring = 12; shared token = 9 |
| Campus Proximity | 15 | Same zone = 15; adjacent zone in campus graph = 9 |
| Date Proximity | 15 | 0–1 days = 15; 2–3 days = 12; 4–7 days = 8; 8–14 days = 4 |
| Description Similarity | 15 | Stopword-filtered tokenized Jaccard + overlap boost |

> Similarity scores rank candidate reports and **never constitute proof of ownership**. Campus staff verification is mandatory before physical handover.
