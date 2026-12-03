/** Author profile for /about-me, taken from the CV. English only: it mirrors the CV wording. */

export type Job = { company: string; domain: string; role: string; period: string; points: string[] };
export type Project = { name: string; version: string; blurb: string; tags: string[] };

const GH = "https://github.com/bakhod1r";

export const profile = {
  name: "Bakhodir Mansurov",
  role: "Full-Stack & DevOps Engineer",
  location: "Tashkent, Uzbekistan",
  summary:
    "Full-stack and DevOps engineer with 5 years of Go experience building production systems in fintech, telecom, e-commerce, CRM and marketplace domains. I care about payments that never double-charge, services that deploy without downtime, and systems that tell you when they are unwell. On the front end I build with React and TypeScript.",
  focus: [
    { title: "Distributed systems", text: "Async pipelines, workers, distributed locks, idempotency, DLQs." },
    { title: "Fintech & payments", text: "Payment providers, reconciliation, no double charges." },
    { title: "DevOps & cloud", text: "Docker Swarm, Terraform, AWS, CI/CD, zero-downtime deploys." },
    { title: "Databases", text: "PostgreSQL tuning, replication, MongoDB transactions, Redis." },
  ],
  links: [
    { label: "GitHub", href: GH },
    { label: "LinkedIn", href: "https://www.linkedin.com/in/baxodir-mansurov-602bb2283/" },
    { label: "LeetCode", href: "https://leetcode.com/u/bakhod1r/" },
  ],
  github: GH,
};

export const jobs: Job[] = [
  {
    company: "Wayll",
    domain: "Investment & fintech platform",
    role: "Full-Stack Software Engineer",
    period: "May 2026 – Present",
    points: [
      "Own the payment service end to end: providers, A2C/C2A flows, withdrawals, card processing and multi cash desks for dividends, deposits and top-ups.",
      "Built a reconciliation worker that continuously detects status, amount and missing-record mismatches across two payment providers.",
      "Designed layered idempotency and concurrency control (distributed locks, idempotency keys, explicit payment states, time-window dedup) to prevent duplicate charges.",
      "Decoupled 100k+ investor notifications from payments with an async RabbitMQ pipeline; added MongoDB multi-document transactions to kill partial writes.",
      "Provisioned AWS with Terraform, set up a Teleport cluster for certificate-based audited SSH, and deployed Metabase on Aurora.",
      "Migrated the full Jira and Jira Helpdesk archive (10k issues, verified count-for-count against the source) into a self-hosted tracker, by building an import CLI, idempotent project/role bootstrap and 1-to-1 Jira API route parity.",
    ],
  },
  {
    company: "Turon Telecom",
    domain: "Telecommunications & digital services",
    role: "Software Engineer",
    period: "Dec 2024 – May 2026",
    points: [
      "Cut payment p95 latency by 20% with zero downtime by rewriting a PHP backend and a redundant Go proxy as one gRPC Payment service.",
      "Integrated 10+ systems: payment providers, MyID, SMS gateways, legacy billing, Cinerama.uz.",
      "Built a Go scheduling platform for autopayments, installments, loyalty tiers, cashback and tariff activation with row-level locking.",
      "Ran 8 Go microservices on Docker Swarm with rolling updates and auto-rollback; Prometheus, Grafana, Loki and Alertmanager to Telegram; PostgreSQL streaming replication.",
    ],
  },
  {
    company: "Vanguard",
    domain: "Food delivery startup",
    role: "Software Engineer",
    period: "Apr 2024 – Dec 2024",
    points: [
      "Designed the system architecture, diagrams and technical docs.",
      "Reworked product variant selection as a trie over dot-separated prefix paths instead of scanning the full variant matrix.",
      "Set up production from scratch: TLS, firewall, SSH hardening, secrets and DB backups.",
    ],
  },
  {
    company: "Iqro Agency",
    domain: "Education CRM & restaurant automation",
    role: "Software Engineer",
    period: "Aug 2023 – Apr 2024",
    points: [
      "Built a production CRM for education centers and a restaurant ordering bot.",
      "Tuned PostgreSQL with CTEs, targeted indexes and query-plan analysis.",
      "Cut AWS cost with a scheduled Lambda that terminates untagged EC2 instances.",
    ],
  },
  {
    company: "Smart Code",
    domain: "Marketplace, CRM & e-commerce",
    role: "Software Engineer",
    period: "Mar 2022 – Aug 2023",
    points: [
      "Cut hot API response times by 30% with a tuned pgx pool and removed N+1 queries.",
      "Implemented retry-safe multi-provider payments and GiST-indexed polygon real-estate search.",
    ],
  },
];

export type Featured = { name: string; tagline: string; stack: string[]; points: string[] };

/** Closed-source product work worth showing next to the open source libraries. */
export const featured: Featured = {
  name: "WAY Tracker",
  tagline: "Internal task management and helpdesk platform: Jira/Linear-style agile tracker, sprint and Gantt planner, Telegram-integrated support inbox.",
  stack: ["Go", "React 19", "TypeScript", "TanStack Query", "PostgreSQL", "Redis", "Asynq", "MinIO", "WebSockets", "Docker Compose"],
  points: [
    "Built full stack on Go (Clean Architecture) and React 19 + TypeScript: Kanban boards, sprints and backlog, Gantt timelines, team analytics, support inbox.",
    "Designed a zero-dependency design system from scratch: 14 light and dark themes, per-user wallpapers with frosted-glass surfaces, accessible portal dropdowns, modals and a right-side inspector drawer.",
    "Optimistic, zero-flicker drag-and-drop for status changes and column reordering with TanStack Query v5; per-user UI settings synced to PostgreSQL over REST.",
    "Multi-project RBAC, custom workflow statuses in EN / UZ / RU (535+ i18n keys at full parity), AI-assisted translation, real-time WebSocket updates, Telegram linking and notifications, S3/MinIO attachments.",
    "Containerized Go, PostgreSQL, Redis, Asynq and MinIO with Docker Compose and Goose SQL migrations.",
  ],
};

/** Best open source work, picked by usefulness and maturity. */
export const projects: Project[] = [
  {
    name: "bridgex",
    version: "v0.1.1",
    blurb: "Self-hosted tunnels in Rust: HTTP and raw TCP, TLS by default, one static binary per side, Prometheus metrics, request inspector.",
    tags: ["rust", "networking"],
  },
  {
    name: "guard",
    version: "v0.6.1",
    blurb: "Authorization and API security for Go: sessions, RBAC, ABAC, API keys, rate limiting, audit logging.",
    tags: ["security", "auth"],
  },
  { name: "oneenv", version: "v1.10.3", blurb: "Parse .env files straight into Go structs. Zero dependencies, pure stdlib.", tags: ["config", "stdlib"] },
  { name: "synth", version: "v1.8.0", blurb: "Locale-aware synthetic data engine for API and load testing.", tags: ["testing", "data"] },
  { name: "env4ci", version: "v1.0.1", blurb: "Sync .env secrets with GitHub Actions, GitLab CI/CD and HashiCorp Vault.", tags: ["devops", "ci/cd"] },
  { name: "seedora", version: "v0.9.0", blurb: "Discovers your database schema and generates realistic seed data.", tags: ["database", "testing"] },
  { name: "spector", version: "v0.7.0", blurb: "OpenAPI docs generator that auto-detects routes in Gin, Chi and stdlib.", tags: ["api", "docs"] },
  {
    name: "phonex",
    version: "v0.2.0",
    blurb: "Phone parsing, validation and formatting generated from libphonenumber. Zero-allocation parsing.",
    tags: ["parsing", "perf"],
  },
  {
    name: "uax",
    version: "v0.1.0",
    blurb: "Client intelligence from User-Agent, Client Hints and fetch metadata, with confidence per field.",
    tags: ["http", "perf"],
  },
];

export const skills: { group: string; items: string[] }[] = [
  { group: "Languages", items: ["Go (primary, 5 years)", "Rust", "TypeScript", "Python", "SQL"] },
  {
    group: "Backend & APIs",
    items: ["Clean Architecture", "REST", "gRPC", "WebSockets", "Webhooks", "Rate limiting", "Chi", "Gin", "Telegram Bot API"],
  },
  {
    group: "Distributed systems & payments",
    items: ["Idempotency", "Distributed locking", "Reconciliation", "Optimistic concurrency", "RabbitMQ", "Asynq", "Redis Pub/Sub", "DLQ"],
  },
  {
    group: "Data",
    items: ["PostgreSQL (tuning, replication, JSONB, pgx)", "MongoDB transactions", "Redis", "MySQL", "Aurora", "MinIO / S3", "Goose migrations"],
  },
  {
    group: "Security",
    items: ["Argon2id", "JWT & sessions", "HMAC request signing", "RBAC / ABAC", "TLS (rustls)", "SSH certificates (Teleport)", "Secrets management"],
  },
  {
    group: "Infra & observability",
    items: ["Docker Swarm", "Docker Compose", "Terraform", "AWS", "GitHub Actions", "GitLab CI", "Nginx", "Prometheus", "Grafana", "Loki", "Alertmanager"],
  },
  { group: "Frontend", items: ["React 19", "TypeScript", "TanStack Query", "React Router", "Vite", "Design systems", "Accessibility", "i18n"] },
];

export const education = "BSc in Electrical Engineering, Navoi State Mining and Technology University (2018 – 2022)";
export const certificates = ["HackerRank SQL (Advanced), 2024", "HackerRank Go (Basic), 2023"];
