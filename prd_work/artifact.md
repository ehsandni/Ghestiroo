# Template distillation contract

## Reference

- Retained reference: `C:\Users\Ehsan\Documents\ChatGPT\Ghestiroo\prd_work\reference_snapshot.docx`
- Snapshot SHA-256: `93B76B73EEEA9812BA911504DE879CB2D4714CF55C5CDE0B4C94BEBB25FF9F9B`
- Retained source: `C:\Users\Ehsan\Desktop\edni_abckup\Ghestiroo\Planning\comperhensive prd.docx`
- Recorded page count: 61 (`docProps/app.xml`)
- Section count: 1, Letter portrait, one-inch margins on all sides.
- Evidence: `template-style-evidence.json`; `section_audit.py`, `heading_audit.py`, `images_audit.py`, `fields_report.py`, `footnotes_report.py`, and content-control inventory were run against the snapshot.
- Render status: the supplied renderer could not find `soffice.exe` on this Windows runtime. A Word COM PDF fallback was also unavailable because this task has no interactive Word COM session. Page-image evidence is unresolved; structural/package validation is required before delivery.

## Page system and typography

- Single Letter portrait section: 8.5 x 11 in; margins left/right/top/bottom = 1.0 in.
- No drawings, fields, footnotes, endnotes, content controls, headers, or footers are present. There are no separate page-pattern or landscape-section rules to preserve.
- Main title: `Normal` style with direct formatting; Times New Roman, 24 pt, bold, #1A1A1A, justified, 16.8 pt before and 5 pt after.
- Major section headings: same direct format as title.
- Subsection headings: Times New Roman, 18 pt, bold, #1A1A1A, justified, same paragraph spacing.
- Body: Times New Roman, 13.5 pt, #1A1A1A, justified, 12 pt before and after.
- All source headings use direct formatting rather than Word Heading styles. Preserve that behavior for source-derived content; use the same hierarchy for new content.
- Source has 9 tables, simple visible-grid style, and no images. Preserve all pre-existing table structure and add only matching tables where the new requirement needs scan-friendly comparison.

## Content flow

1. Document title and version history
2. Executive summary
3. Problem statement
4. Product goals
5. Definition of success
6. Users and roles
7. Assumptions
8. End-to-end user journeys
9. Functional requirements: information architecture, public pages, catalog, search, reservation, account, payment, CRM, support, content, and admin
10. Non-functional requirements
11. Test requirements
12. Deployment requirements
13. Internal release plan
14. Product metrics
15. Essential feature summary
16. MVP proposal
17. Future development

## Editable slot map

- `word/document.xml` paragraph 0: title; replace with the Qesti Roo product PRD title.
- Paragraph 1 and table 0 product field: product identity.
- Table 1 version row: new initial version record.
- Paragraphs 7-24: executive-summary scope; adapt to add installment purchase.
- Paragraphs 27-35, 39-55, and 59-68: product problem, goals, and success conditions; retain travel-platform scope and add installment success conditions.
- Paragraphs 154-165: assumptions; append payment-policy decisions and clearly identify unresolved business decisions.
- Paragraphs 184-197: cash booking journey; retain cash path and add a companion installment journey after source section 8.4.
- Paragraphs 492-507: payment module; retain cash payment requirements and extend with installment design.
- Paragraphs 509-531, 633-706, 707-768, 769-857, 858-897, 898-1013, 1014-1027, 1028-1091: preserve the baseline content and append Qesti Roo-specific requirements, tests, rollout, metrics, MVP, and future work.
- A new section 18 after the source content is allowed. It must consolidate the normative installment policy, workflows, data model, API requirements, acceptance criteria, and open decisions. It must not delete any source requirement.

## Package preservation

- Package inventory has 12 parts: content types, root rels, `word/document.xml`, document rels, theme, settings, numbering, styles, web settings, font table, core properties, app properties.
- Preserve-only parts: theme, numbering, settings, web settings, font table, root rels, document rels, and content types. The only permitted style-part deviation is the addition of a black `Title` paragraph style for the visible document title, required by the document authoring contract.
- Editable parts: `word/document.xml`, core/app properties only when needed to identify the new product and update document statistics.
- No opaque `customXml`, comments, drawings, fields, headers/footers, footnotes, or controls are present.

## Fidelity gates

- The retained snapshot must retain its recorded SHA-256 unchanged.
- Output is created from a working copy of the snapshot; baseline tables and all source sections remain present.
- Final structural audit must confirm one Letter portrait section, nine original tables plus any documented new tables, no unexpected images/fields/footnotes/content controls, and usable direct typography.
- Validate all inserted payment math, state transitions, requirement identifiers, and table values using text and OOXML inspection.
- Visual page-image verification remains unresolved unless a compatible renderer becomes available; do not claim visual render QA in the final document.
