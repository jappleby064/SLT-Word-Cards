/* Answer matching. Pure functions, shared by the game, the build script and the tests. */
(function (root) {
  function normaliseText(s, ignore = []) {
    const words = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/['’‘`]/g, '')
      .replace(/&/g, ' and ')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim().split(' ');
    if (words.length > 1 && ['a', 'an', 'the'].includes(words[0])) words.shift();
    // Words such as "nerve" or "aphasia" that add nothing within one question.
    const kept = words.filter((w) => !ignore.includes(w));
    return (kept.length ? kept : words).join(' ');
  }

  // Never strips diacritics or changes case: one symbol is a different sound.
  function normaliseIpa(s) {
    return s.normalize('NFD')
      .replace(/[\s/[\]]/g, '')
      .replace(/[\u0361\u035c]/g, '')
      .replace(/ʧ/g, 'tʃ').replace(/ʤ/g, 'dʒ')
      .replace(/g/g, 'ɡ').replace(/:/g, 'ː').replace(/'/g, 'ˈ');
  }

  /* Whole-word transcription. Stress and syllable marks are optional, and different
     ways of writing the same British vowel or r count as the same. */
  function normaliseTranscription(s) {
    return normaliseIpa(s)
      .replace(/[ˈˌ.]/g, '')
      .replace(/r/g, 'ɹ')
      .replace(/ɛː|eː|ɛə/g, 'eə').replace(/ɛ/g, 'e')
      .replace(/a(?![ɪʊ])/g, 'æ');
  }

  // Edit distance; swapping two neighbouring letters counts as one edit.
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[a.length][b.length];
  }

  const allowance = (s) => {
    const n = s.replace(/ /g, '').length;
    return n >= 9 ? 2 : n >= 5 ? 1 : 0;
  };

  const normalise = (s, q) => {
    if (q.input === 'transcribe') return normaliseTranscription(s);
    if (q.input === 'choice') return normaliseIpa(s);
    return normaliseText(s, q.ignore);
  };

  function shuffle(list, random = Math.random) {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /* Seven options for a choice question: up to four right answers, always including one
     at the question's top level, and wrong ones for the rest. */
  const OPTIONS = 7;
  function pickOptions(q, random) {
    const right = shuffle(q.answers, random).sort((a, b) => b.level - a.level);
    const wrong = shuffle(q.rejects, random).map((symbol) => ({ symbol, answer: null }));
    const wanted = Math.max(4, OPTIONS - wrong.length);
    const chosen = [right[0], ...shuffle(right.slice(1), random).slice(0, wanted - 1)]
      .map((answer) => ({ symbol: answer.answer, answer }));
    return shuffle([...chosen, ...wrong.slice(0, OPTIONS - chosen.length)], random);
  }

  /* Returns { status, answer }:
     empty | accepted | refused | unclear (a near miss that could be more than one thing) */
  function matchAnswer(raw, q) {
    const typed = normalise(raw, q);
    if (!typed) return { status: 'empty' };
    const forms = (a) => [a.answer, ...(a.aliases || [])].map((f) => normalise(f, q));
    const rejects = (q.rejects || []).map((r) => normalise(r, q));

    if (rejects.includes(typed)) return { status: 'refused' };
    const exact = q.answers.find((a) => forms(a).includes(typed));
    if (exact) return { status: 'accepted', answer: exact };
    if (q.input !== 'text') return { status: 'refused' };

    const max = allowance(typed);
    if (!max) return { status: 'refused' };
    const near = q.answers
      .map((a) => ({ a, d: Math.min(...forms(a).map((f) => distance(typed, f))) }))
      .sort((x, y) => x.d - y.d);
    const [best, second] = near;
    if (!best || best.d > max) return { status: 'refused' };
    if (rejects.some((r) => distance(typed, r) <= best.d)) return { status: 'refused' };
    if (second && second.d === best.d) return { status: 'unclear' };
    return { status: 'accepted', answer: best.a };
  }

  const api = { normalise, distance, allowance, matchAnswer, shuffle, pickOptions, OPTIONS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Match = api;
})(this);
