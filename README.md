# Practice records

Staff records for independent biokinetics practices. Access is invite-only. Each practice is isolated by membership checks and Postgres row-level security.

The interface supports English and French, light and dark themes, and a user-controlled text size. Those preferences are changed in account settings after sign-in. Demonstration records are synthetic.

WhatsApp reminders and patient booking can be configured for each practice. Until the WhatsApp credentials are saved, outbound messages are stored for review. The webhook path is `/api/whatsapp/webhook`. The scheduled job at `/api/cron/whatsapp-reminders` runs once per day and uses `CRON_SECRET`. Staff can still send due reminders from the WhatsApp page.

## Local setup

1. Install Node.js 22 and PostgreSQL 16.
2. Copy `.env.example` to `.env.local` if setup has not already written it.
3. Create the local roles and database:

```bash
npm install
npm run db:setup
npm run db:migrate
npm run db:seed
npm run dev
```

`db:setup` writes `.env.local` when that file is missing. It creates a migration owner and a runtime role that does not own tables and does not bypass row-level security.

Open [http://localhost:3000](http://localhost:3000).

## Demonstration sign-in

Password for every demonstration account: `DemoPass123!`

| Email | Access |
| --- | --- |
| yuki.t@example.com | Clinician at Hashona Biokinetics |
| hannah.h@example.com | Clinician at Hashona Biokinetics and Riverside Biokinetics |
| fiona.g@example.net | Reception at Hashona Biokinetics |
| yosef.c@example.com | Billing at Hashona Biokinetics |
| omar.l@example.org | Suspended membership at Hashona Biokinetics |
| olivia.t@example.org | Owner at Hashona Biokinetics |
| peta.w@example.com | Owner at Riverside Biokinetics |
| zara.a@example.net | Platform operator |

Owners, practice administrators, and the platform operator must enroll an authenticator before opening a workspace. Demonstration accounts are seeded without that enrollment.

When `APP_ENV` is not `production`, the workspace shows that the records are demonstration data.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build the application |
| `npm run typecheck` | Check TypeScript |
| `npm run lint` | Run ESLint |
| `npm test` | Run integration checks |
| `npm run test:e2e` | Run browser checks |
| `npm run db:migrate` | Apply versioned SQL migrations |
| `npm run db:seed` | Load synthetic demonstration records |

## Scope

This release covers staff records, scheduling, manual payments, claim tracking, progress-report PDFs, and private attachments. It does not include subscription billing, automated medical-aid submission, card payments, a patient login, or custom domains.

Operations notes, including preview and production isolation, file storage, backup, and rollback, are in [docs/operations.md](docs/operations.md).
