# 0033. AI scopes per connection, and who may connect

- Status: Accepted
- Date: 2026-12-12
- Decider: product owner (accepted 2026-12-12, PR #121)

## Context
Spec 017 opens every web feature to the AI, but the person who connects picks which groups of work the AI
gets and whether each is read-only or read and write (default: nothing on). Spec 016 let only managers
connect with one fixed set of tools; spec 017 lets every active Huynh trưởng connect, with the rights they
have on the web (PO, 2026-12-12). ADR 0031 has no scope column; `ai_connection` rows from spec 016 exist.

## Options
1. **Scope stored on the connection, chosen on our consent page.** `ai_connection.scope` is JSON
   `{group: "read" | "write"}`; groups are a fixed list in code (members, structure, leaders, attendance,
   activities, assets, unit_info, files). The guard looks it up with the connection on every call. The
   consent page shows the toggles, off by default; the AI app's own requested `scope` string is ignored
   (the token response returns what was granted). Pros: independent of how Claude, ChatGPT or Gemini treat
   OAuth scopes; one lookup already made per call; revoking or changing is the same row. Cons: changing a
   scope means a new connection (old one revoked by the person).
2. **Standard OAuth scopes requested by the AI app** (`members:write`, …). Pros: protocol-native. Cons: the
   AI apps do not let the person tune them; each vendor requests differently; most request none.
3. **Per-tool toggles.** Pros: finest control. Cons: ~25 toggles on a phone screen; no one will read them.
4. **All or nothing, as spec 016.** Contradicts spec 017.

## Decision
Option 1 (proposed).
- Groups and their tools are one exported table `AI_GROUPS`; every tool names its group and whether it
  reads or writes. A write tool needs `write`; a read tool needs `read` or `write`. No tool belongs to two
  groups. Reference tools (`describe_schema`, `get_guide`, lunar date conversion) need no group.
- Default at consent: every group off. A connection with an empty scope can only call reference tools.
- Existing spec 016 connections are migrated to `{members: "write"}` (what they could already do) and keep
  their original expiry.
- Who may connect: any active Huynh trưởng of the unit (the consent page's unit picker lists the units where
  the person is active). The guard's per-call check changes from "active manager" to "active Huynh trưởng
  of that unit"; every tool then applies the web's own role helper (`canEditMember`, `canManageStructure`,
  …) for the grantor, so a Đoàn trưởng's AI can edit only their Đoàn. A grantor who left or is no longer
  active still revokes the connection on the spot (spec 016 K5).
- The connection list and audit log: managers see the whole unit; others see their own (spec 016 J4).

## Consequences
- Easier: the person sees and limits exactly what the AI can do; one source of truth for tool access.
- Harder: a scope change needs a new connection; a new group later needs the table, the consent text and a
  migration default; more Huynh trưởng can connect, so more children's data can reach AI providers: the
  consent text and parental-consent wording (spec 016 T7) must cover all leaders, not only managers.
