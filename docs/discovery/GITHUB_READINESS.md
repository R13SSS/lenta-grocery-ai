# GITHUB_READINESS — Lenta Grocery AI

| Field | Value |
|---|---|
| Version | 1.3 (Phase 01.2) |
| Checked | 2026-11-26, via the session's GitHub connection (repo listing, clone, push) and Claude in Chrome (owner's signed-in github.com session) |

## 1. Repository

| Item | Result | Evidence |
|---|---|---|
| Repository | `R13SSS/lenta-grocery-ai` — https://github.com/R13SSS/lenta-grocery-ai | VERIFIED (repo listing; settings page) |
| Owner | Personal account `R13SSS` | VERIFIED |
| Visibility | **Private** ("This repository is currently private.") | VERIFIED (settings page) |
| Default branch | `main` | VERIFIED (settings page; `git ls-remote`) |
| Initial content | One commit `5c9f9b7` "Initial commit" with `README.md` (owner-created, 2026-11-26 00:31 MSK) — preserved unchanged | VERIFIED (clone) |
| Duplicate repository created | No | — |
| Other repositories modified | No (`korzina`, `rbx` untouched) | — |

## 2. Integration access

| Capability | Result | Evidence |
|---|---|---|
| Read via session git connection | Yes | `git clone` succeeded |
| Write via session git connection | **Yes** | Branch `docs/phase-01-finalization` pushed (`b71d8d6`); `main` unchanged (`5c9f9b7`) |
| Read via the GitHub MCP tools (`get_file_contents`, `list_branches`) | **No — HTTP 404** for this repo | The installed GitHub App appears not to include this repository; the session git connection is used instead. Owner may add the repo to the GitHub App's repository access if MCP tools are needed later. |
| Repository creation via integration | No — HTTP 403 (2026-11-25) | Recorded in Phase 01.1 |

## 3. GitHub Actions and billing

| Item | Result | Evidence |
|---|---|---|
| Actions enabled for repo | Yes — "Allow all actions and reusable workflows" | VERIFIED (Settings → Actions) |
| Default `GITHUB_TOKEN` permission | Read repository contents and packages | VERIFIED |
| Plan | **GitHub Free** ($0.00/month); Copilot Free ($0.00/month) | VERIFIED (Billing overview) |
| Payment method | **None shown**; billing-information form empty; no active coupon | VERIFIED as displayed (Payment information page) |
| Budgets | 5 account budgets, each **$0.00 / $0.00, status "Usage blocked"**: Actions, Packages, Codespaces, Git LFS, All AI Credit SKUs | VERIFIED (Budgets and alerts page) |
| Included usage alerts | On | VERIFIED |
| Current month | Gross metered $0.07 fully offset by included-usage discount (attributed to another repository); next payment: none | VERIFIED |
| Changes made by Claude | **None.** The required $0 Actions limit already existed, so nothing was changed. | — |

**Incident (no effect):** while opening the Actions budget menu to view its settings, Claude's click opened a "Delete budget" confirmation dialog instead of the edit form. Claude pressed **Cancel**; afterwards all 5 budgets were re-checked and are still present with "Usage blocked". No budget was deleted or edited.

**Open item TQ16 / R31:** GitHub documents that a budget with "stop usage" blocks *additional* usage, and that accounts without a payment method are blocked once included usage is consumed. Whether a $0 budget showing "Usage blocked" also prevents jobs **within** the 2,000 included minutes is not stated on the pages checked. It must be confirmed by running one trivial `workflow_dispatch` job as the first Phase 02 step. The budget must never be deleted or raised to make jobs run.

## 4. Repository preparation (documentation only)

- Branch: `docs/phase-01-finalization` (created from `main`; `main` not modified).
- Content: discovery documents under `docs/discovery/` (v1.3) and the v1.2 snapshot under `docs/discovery/history/v1.2/`. No code, dependencies, workflows, secrets or runtime files.
- Commits: `b71d8d6` (22 documentation files) and a follow-up commit recording these values; file list in ENVIRONMENT_READINESS.md §5.
