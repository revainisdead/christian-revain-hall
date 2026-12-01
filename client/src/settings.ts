/** Global client settings, baked in at build time from the root .env (see quasar.config.js `env`). */

/** Start the board on src/samples/sample-game.json (one move before White mates) instead of the opening. */
export const ENABLE_SAMPLE_GAME_LOAD = process.env.ENABLE_SAMPLE_GAME_LOAD === 'true';

/**
 * "Continue as guest" on the login page: use the board without signing in (for this browser tab
 * only; nothing is saved). Temporary, while Google sign-in is being set up.
 */
export const ENABLE_GUEST_MODE = process.env.ENABLE_GUEST_MODE === 'true';
