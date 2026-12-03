/**
 * The version of the serialised World (DESIGN.md §15 "Local saves"). A save
 * carries the version it was written with; the app opens a save only when the
 * versions match, and offers a new career otherwise. Bump it whenever a change
 * to the schemas would make an older World fail `WorldSchema.parse`, and never
 * for a change that old saves still pass.
 */
export const SCHEMA_VERSION = 3; // 3: the world carries the ledger (2 Dec 2026); 2: silks and the player block
