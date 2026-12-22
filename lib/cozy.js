// Guesses whether a game is cozy from the tags Steam players gave it, most popular tag first.
// You can overrule any guess in the app; that choice is saved as meta[id].cozy.
const STRONG = [97376, 552282, 87918]; // Cozy, Wholesome, Farming Sim
const RELAXING = 1654, LIFE_SIM = 10235, CASUAL = 597;
const NEVER = [1667, 1721, 3978, 4345, 4667, 3878, 1775]; // Horror, Psychological Horror, Survival Horror, Gore, Violent, Competitive, PvP
const TENSE = [19, 1662, 1100689, 1774, 1663, 4026]; // Action, Survival, Open World Survival Craft, Shooter, FPS, Difficult
function isCozy(tags) {
  const top = tags.slice(0, 10); // tags further down are often jokes or one-offs
  if (top.some(t => NEVER.includes(t))) return false;
  if (tags.some(t => STRONG.includes(t))) return true;
  if (top.some(t => TENSE.includes(t))) return false;
  return tags.slice(0, 13).includes(RELAXING) || (tags.includes(LIFE_SIM) && tags.includes(CASUAL));
}
module.exports = { isCozy };
