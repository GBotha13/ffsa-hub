/**
 * Missio WhatsApp join talk-through flag. Hard-off in this draft, read the
 * same way as serve-join/flags.ts (a constant, not an env var). Jack has to
 * OK a separate change before it becomes true in production.
 *
 * MISSIO_WA_JOIN_ENABLED — “I’m new here”, “Find a house church” and the
 * keywords JOIN / HOUSE CHURCH / NEW start the join talk-through
 * (join-flow.ts) and write a connect card row (source whatsapp) on
 * consent. Needs Hub Data's join-fields migration (area, knows_someone,
 * age_range, life_stage, heard_about, baptized, baptism_interest, consent
 * columns and source 'whatsapp') applied first. When off, the menu behaves
 * exactly as before.
 */
export const MISSIO_WA_JOIN_ENABLED = false as boolean;
