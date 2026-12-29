/* Chooses each day's items. Pure functions, shared by the game, the tests and answers.mjs.

   Each type of question is used in the order it appears in questions.csv, so nothing
   repeats until that type runs out. It then starts again from the top. */
(function (root) {
  const FIRST_DAY = Date.UTC(2026, 11, 29); // day 0 (months count from 0)
  const PATTERN = ['text', 'transcribe', 'text', 'choice', 'transcribe', 'text', 'transcribe'];

  // The player's own calendar date, so the items change at their midnight.
  const dayNumber = (date) =>
    Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - FIRST_DAY) / 864e5);

  // Repeatable random numbers, so everyone gets the same seven symbols on the same day.
  function randomFrom(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function questionsFor(day, pool) {
    const used = {};
    return PATTERN.map((type) => {
      const list = pool.filter((q) => q.input === type);
      const perDay = PATTERN.filter((t) => t === type).length;
      const i = day * perDay + (used[type] = (used[type] ?? -1) + 1);
      return list[((i % list.length) + list.length) % list.length];
    });
  }

  const api = { PATTERN, dayNumber, randomFrom, questionsFor };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Daily = api;
})(this);
