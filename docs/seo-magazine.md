# Rubi SEO and the travel magazine

The Next server forwards JSON POSTs at `/api/v1/seo/{operation}` to the private
admin service at `ADMIN_API_ORIGIN`. Set `SEO_SERVICE_TOKEN` to a unique secret
of at least 32 characters on the admin service and give that credential only to
the authorized Rubi Ghestiroo connector. Apply Alembic migrations through
`python -m services.admin.initialize` before updating the frontend.

All commands use `site: "ghestiroo"`. Mutations require a unique `requestId`.
Retrying an identical command returns its recorded response; reusing the key
for a different command returns 409. Each mutation and its receipt commit
together. After creation, use the returned `resourceId` and opaque
`expectedVersion` for changes.

| Operation | Input | Result |
|---|---|---|
| inventory | Optional `data.cursor` | Article records (including drafts) in stable ID order, with nextCursor |
| context | Optional catalog `resourceId` or `data.cursor` | Brand-local tour facts, version and reception timestamp from the latest received snapshot |
| read | Article resourceId | One managed record |
| draft | `data.title`, `data.body`, optional slug, summary, metaTitle, metaDescription, author, links | A private draft with an immutable slug |
| update | Resource and version, changed editorial fields in data | A new version with the previous publication state |
| publish | Resource and reviewed version | A published page with that exact content |
| receipt | Original requestId | Exact response recorded for that mutation, or 404 |
| rollback | Resource, current version and optional `data.changeId` | Reverts the last version, including publication status. A supplied change ID must match the change that produced that version. |

Individual records contain `resourceId`, `version`, `url`, and `data`.
The URL on a draft is its intended publication address. Authors can use
`##` headings, separate paragraphs, inline relative Markdown links, and
`links: [{label, href}]` for related material. Public detail, listing and
sitemap read published rows only. Existing guide and installment links remain
in the magazine.
