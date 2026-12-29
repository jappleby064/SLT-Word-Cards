/* The scoring scale, lowest to highest. Everything that names a level lives here,
   so the scale can be renamed or swapped without touching the game. */
(function (root) {
  // name, fill colour, text colour on that fill. These are not IDDSI's colours.
  const LEVELS = [
    ['Thin', '#a9d3e8', '#1d2a2c'],
    ['Moderately thick', '#74c6b6', '#1d2a2c'],
    ['Pureed', '#b9cf5d', '#1d2a2c'],
    ['Minced and moist', '#f2ca45', '#1d2a2c'],
    ['Soft and bite-sized', '#f2994f', '#1d2a2c'],
    ['Regular', '#ea7564', '#1d2a2c'],
    ['SLTA', '#b03a78', '#ffffff'],
    ['SLT', '#5b2d8c', '#ffffff'],
  ].map(([name, colour, ink], i) => ({ name, colour, ink, points: (i + 1) * 10 }));

  // Level index for a finished game, or null if nothing was accepted.
  function overallLevel(total, prompts) {
    if (!total) return null;
    const i = Math.round(total / prompts / 10) - 1;
    return Math.max(0, Math.min(LEVELS.length - 1, i));
  }

  // Transcription has one right answer, so tries set the level: top first time, one lower per wrong try.
  const levelAfterMisses = (misses) => Math.max(0, LEVELS.length - 1 - misses);

  const api = { LEVELS, overallLevel, levelAfterMisses };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Levels = api;
})(this);
