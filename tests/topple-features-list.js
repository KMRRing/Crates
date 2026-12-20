// What each Topple level adds, for tests/topple-features.mjs and the search for the games on record (tests/topple-reached.js).
/** What each level adds that a player must engage with, as `tagsOf` names it. */
export const FEATURES = {
  2: ["mix", "heavy", "gilded"], 3: ["mix", "down", "gilded"], 4: ["spring", "gate", "heavy"], 5: ["mix", "drop", "link"],
  6: ["ball", "cup", "down"], 7: ["link", "drop", "rainbow"], 8: ["gate", "down", "drop"], 9: ["mix", "gate", "spring", "link", "ball", "cup", "rainbow"],
};
/** What stands in a level's way (not something to use but something to get round), by the map keys that make it. */
export const OBSTACLES = { 4: ["water"], 9: ["water", "rock"] };
/** The level's spec with those obstacles taken off its table. */
export const without = (spec, keys) => {
  const strip = m => Object.fromEntries(Object.entries(m || {}).filter(([k]) => !keys.includes(k)));
  return { ...spec, map: strip(spec.map), layers: spec.layers && spec.layers.map(strip) };
};
