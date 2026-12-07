# APEXNOVA Plugin API v1.0 (`apexnova.plugin/v1`)

This document specifies the declarative plugin manifest, sandbox security model, per-user encrypted credential vault, custom assistant schema, and Admin review lifecycle for **ApexNova AI**.

---

## 1. Security Architecture & Sandbox Guarantees

1. **Zero Arbitrary Code Execution**: Plugins never run `eval()`, `new Function()`, Node `vm`, or shell commands. Every plugin declares one of three restricted runtime modes:
   - `prompt_tool` — Bounded AI prompt template with `{{input}}` substitution.
   - `template_transform` — Deterministic server-side math/unit/JSON/CSV/text transforms.
   - `json_webhook` — SSRF-hardened HTTPS-only JSON API call to explicitly declared public `allowedHosts`.
2. **SSRF & Network Hardening (`json_webhook`)**:
   - HTTPS required (`http://`, `file://`, `ftp://` rejected).
   - Hostname must match the plugin manifest's `allowedHosts`.
   - DNS resolution verifies that no resolved IPv4/IPv6 address belongs to loopback (`127.0.0.0/8`, `::1`), RFC1918 private networks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local / cloud metadata (`169.254.169.254`), or CGNAT (`100.64.0.0/10`).
   - Redirects are blocked (`redirect: 'error'`), timeout is capped at `6.5s`, and response payloads are capped at `64 KB`.
3. **Per-User AES-256-GCM Credential Vault**:
   - Credentials saved by a user for a plugin are encrypted at rest with AES-256-GCM keyed strictly by `uid::pluginId`.
   - Plaintext secrets are never returned by any API endpoint, never logged, and automatically wiped when a user uninstalls the plugin.
4. **Mandatory Admin Approval Before Public Listing**:
   - All community plugins and public custom assistants enter `pending_review`.
   - Only Owner Admin accounts can approve, reject, suspend, or restore listings via `/api/community/admin/*`, with every moderation event appended to `data/community-audit.json`.

---

## 2. Permission Scopes

| Scope | Capability |
|---|---|
| `ai:prompt` | Execute bounded AI prompt template on user-provided input only |
| `text:transform` | Deterministic JSON formatting, CSV conversion, or word/reading stats |
| `math:compute` | Safe recursive-descent math expression evaluation & unit conversion |
| `web:fetch_json` | SSRF-checked HTTPS JSON fetch against declared public `allowedHosts` |
| `workspace:tasks` | Format structured checklists for user workflows |

---

## 3. REST API Reference

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/community/catalog` | Optional Bearer | Returns approved public plugins, public assistants, and (if signed in) caller's installed plugins, saved assistants, and authored items |
| `GET /api/community/assistants/share/:shareSlug` | Public | Fetch an unlisted or approved public custom assistant by share slug |
| `POST /api/community/plugins/validate` | Public (rate-limited) | Validate a plugin manifest against `apexnova.plugin/v1` rules before submission |
| `POST /api/community/plugins` | Firebase Bearer | Submit a new community plugin (`status: pending_review`) |
| `PATCH /api/community/plugins/:id` | Owner/Admin Bearer | Update owned plugin version/manifest (non-admin edits re-enter review) |
| `DELETE /api/community/plugins/:id` | Owner/Admin Bearer | Delete owned community plugin |
| `POST /api/community/plugins/:id/install` | Firebase Bearer | Install an approved plugin for the calling user |
| `PATCH /api/community/plugins/:id/state` | Firebase Bearer | Toggle `enabled` or `updateToLatest` |
| `DELETE /api/community/plugins/:id/install` | Firebase Bearer | Uninstall plugin and wipe stored vault credentials |
| `POST /api/community/plugins/:id/credentials` | Firebase Bearer | Save per-user encrypted API key (returns masked preview only) |
| `DELETE /api/community/plugins/:id/credentials` | Firebase Bearer | Delete stored credential from vault |
| `POST /api/community/plugins/:id/execute` | Optional / Required for user-key plugins | Execute plugin inside the sandbox |
| `POST /api/community/plugins/:id/reviews` | Firebase Bearer | Add or update a 1–5 star review on an approved plugin |
| `POST /api/community/assistants` | Firebase Bearer | Create a custom AI assistant (`private`, `unlisted`, or `public` -> `pending_review`) |
| `PATCH /api/community/assistants/:id` | Owner/Admin Bearer | Edit owned custom assistant |
| `DELETE /api/community/assistants/:id` | Owner/Admin Bearer | Delete owned custom assistant |
| `POST /api/community/assistants/:id/save` | Firebase Bearer | Save or unsave an assistant |
| `POST /api/community/assistants/:id/reviews` | Firebase Bearer | Rate & review an approved assistant |
| `POST /api/community/reports` | Firebase Bearer | File a security, broken, misleading, privacy, or abuse report |
| `GET /api/community/admin/overview` | Owner Admin Bearer | Fetch pending submissions, reports, all listings, and audit log |
| `POST /api/community/admin/moderate` | Owner Admin Bearer | Approve, reject, suspend, restore, resolve, or dismiss |

---

## 4. Example Valid Plugin Manifests

### A. Prompt Tool Example
```json
{
  "apiVersion": "1.0",
  "name": "SQL Schema Reviewer",
  "version": "1.0.0",
  "category": "coding",
  "description": "Audits SQL CREATE TABLE statements for missing indexes and foreign key integrity.",
  "documentation": "Paste one or more SQL CREATE TABLE definitions to receive prioritized schema recommendations.",
  "permissions": ["ai:prompt"],
  "dataAccessNotice": "Only the SQL snippet you submit is processed. No database credentials are accessed.",
  "runtime": {
    "type": "prompt_tool",
    "promptTemplate": "Audit this SQL schema for indexes, keys, and safety:\n\n{{input}}",
    "inputPlaceholder": "CREATE TABLE users (id INT PRIMARY KEY, email TEXT);"
  },
  "supportedWorkflows": ["chat", "command"]
}
```

### B. Deterministic Transform Example
```json
{
  "apiVersion": "1.0",
  "name": "CSV Quick Converter",
  "version": "1.0.0",
  "category": "utilities",
  "description": "Deterministically converts CSV rows into formatted JSON locally inside the sandbox.",
  "documentation": "Paste comma-separated text with a header row to convert it instantly without external API calls.",
  "permissions": ["text:transform"],
  "dataAccessNotice": "Processed deterministically in memory; nothing is sent to third-party servers.",
  "runtime": {
    "type": "template_transform",
    "transformOperation": "csv_to_markdown"
  },
  "supportedWorkflows": ["chat", "command", "creator"]
}
```
