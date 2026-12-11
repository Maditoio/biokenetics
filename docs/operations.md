# Operations

## Environment

Copy `.env.example` and set each value for the environment that will run the application.

| Variable | Role |
| --- | --- |
| `APP_ENV` | `development`, `preview`, or `production`. Demonstration labeling is shown when this is not `production`. |
| `APP_BASE_URL` | Public origin used for invitation links. |
| `BETTER_AUTH_SECRET` | Session signing secret. |
| `BETTER_AUTH_URL` | Origin expected by the authentication library. |
| `DATABASE_URL` | Runtime role. This role must not own tables and must not have `BYPASSRLS`. |
| `DATABASE_MIGRATE_URL` | Migration owner used only for schema changes. |
| `ID_ENCRYPTION_KEY` | 32-byte key, base64 encoded, for stored identity numbers. |
| `ID_LOOKUP_KEY` | 32-byte key, base64 encoded, for practice-scoped identity lookup hashes. |
| `RESEND_API_KEY` | Optional. When this and `RESEND_FROM` are set, invitations and reset messages are sent by email. |
| `RESEND_FROM` | Sender address used with `RESEND_API_KEY`. |
| `BLOB_STORE_ID` | Optional private Vercel Blob store. |
| `BLOB_READ_WRITE_TOKEN` | Optional Blob token. When neither Blob value is set, files are stored under `.data/files`. |
| `DATABASE_DRIVER` | Set to `neon` when the connection string points at Neon. Application queries use a session connection so tenant settings stay on the same transaction. |
| `CRON_SECRET` | Bearer secret required by `/api/cron/whatsapp-reminders`. |

Keep migration credentials out of the runtime environment used by request handling.

## Local Postgres

`npm run db:setup` creates the database `biokinetics`, the owner role `biokinetics_owner`, and the runtime role `biokinetics_app`. Local role passwords are development values written only for this machine.

Apply schema changes with `npm run db:migrate`. Load synthetic records with `npm run db:seed`. Seed is intended for a non-production database.

## Preview and production isolation

Use a separate database, encryption keys, authentication secret, and Blob store for each environment. Preview deployments must not share production credentials or production records.

Set `APP_ENV=production` only for the production deployment. Preview and local environments should keep a non-production value so demonstration labeling remains visible when sample data is present.

Do not load real patient records into preview or local databases.

## Files

Attachments and issued report PDFs are private. The application streams them only through authorized routes after membership, permission, and clearance checks.

When `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` is set, storage uses private Vercel Blob. Otherwise files stay in the private local directory `.data/files`.

Upload checks cover file signature, declared type, and the practice size limit. A malware-scanning service is a decision to make before live records are stored. The application does not report that a malware scan has taken place.

## Invitations

Invitation tokens are stored as hashes. If `RESEND_API_KEY` and `RESEND_FROM` are set, the inviter is told that email was sent. If mail is not configured, the acceptance link is shown to the inviter. The interface reports which of those occurred.

## Backup and restore

Back up database rows and attachment objects together.

1. Take a Postgres dump of the application database, including schema and data.
2. Copy the private Blob objects, or the local `.data/files` directory, and keep the stored paths recorded on attachment and report rows.
3. Restore the dump into an empty database owned by the migration role.
4. Reapply grants for the runtime role if the restore target does not already have them. Migration `0002_grants.sql` records those grants.
5. Restore attachment objects to the same paths referenced by `attachments.blob_path` and `progress_reports.pdf_path`.
6. Point `DATABASE_URL` at the runtime role and confirm that a cross-practice read still returns no rows.

A restore that recovers rows without the matching files leaves downloads unavailable. A restore that recovers files without the rows leaves unused objects.

## Rollback

Application rollback is a previous deployment of the same schema version, or a deployment that remains compatible with the applied migrations.

Schema rollback is a restore of the database backup taken before the migration, followed by the matching application version. Do not drop tenant tables while runtime traffic is active.

After rollback, rotate `BETTER_AUTH_SECRET` only if sessions from the failed deployment must be invalidated. Changing identity keys makes stored identity numbers unreadable and lookup hashes unmatched, so restore the keys that belong to that backup.

## WhatsApp

Each practice stores its own WhatsApp phone number ID, access token, verify token, and optional app secret. Tokens are encrypted with the identity encryption key. The webhook verifies the token on subscription and checks the signature when an app secret is saved.

Patients book by messaging the practice number. The sender is matched to an active patient by contact number. A booking is created only after the patient confirms an available time. Reminders include the practice name and appointment time.

When delivery credentials are missing, the application stores the outbound message and records the reminder without claiming that WhatsApp delivered it.

The scheduled job at `/api/cron/whatsapp-reminders` runs once per day. Staff can still send due reminders from the WhatsApp page.

The webhook address is the application origin followed by `/api/whatsapp/webhook`. In production, inbound posts are accepted only when an app secret is saved and the request signature matches. Booking replies ask for a date within the next 90 days, offer open times from the practice booking hours, and create the appointment only after the patient confirms. A patient can also list upcoming appointments or cancel one after confirmation.

Outside production, the WhatsApp page can simulate an inbound message so staff can check the booking replies before the number is connected.

## Open decisions

The following remain open before production use:

- Hosting provider and region
- Record retention period
- Tax treatment of invoices
- Service codes used on invoices and claims
- Malware-scanning vendor for uploaded files
