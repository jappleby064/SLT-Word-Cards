/* On-screen IPA keys, English sounds only. Names are neutral symbol names, because a
   phonetic description ("voiceless dental fricative") would give answers away. */
(function (root) {
  const CONSONANTS = [
    ['p'], ['b'], ['t'], ['d'], ['k'], ['ɡ', 'g'],
    ['m'], ['n'], ['ŋ', 'eng'], ['f'], ['v'], ['θ', 'theta'], ['ð', 'eth'],
    ['s'], ['z'], ['ʃ', 'esh'], ['ʒ', 'ezh'], ['h'], ['tʃ', 't esh'], ['dʒ', 'd ezh'],
    ['l'], ['ɹ', 'turned r'], ['j'], ['w'],
    ['ʔ', 'question mark without the dot'], ['ɾ', 'fish-hook r'], ['ɫ', 'l with tilde'],
    ['ʍ', 'turned w'], ['x'],
  ];
  const VOWELS = [
    ['iː', 'i, length mark'], ['ɪ', 'small capital i'], ['e'], ['ɛː', 'epsilon, length mark'],
    ['æ', 'ash'], ['ɑː', 'script a, length mark'], ['ɒ', 'turned script a'],
    ['ɔː', 'open o, length mark'], ['ʊ', 'upsilon'], ['uː', 'u, length mark'],
    ['ʌ', 'turned v'], ['ɜː', 'reversed epsilon, length mark'], ['ə', 'schwa'],
    ['i'], ['u'],
    ['eɪ', 'e, small capital i'], ['aɪ', 'a, small capital i'], ['ɔɪ', 'open o, small capital i'],
    ['aʊ', 'a, upsilon'], ['əʊ', 'schwa, upsilon'], ['ɪə', 'small capital i, schwa'],
    ['eə', 'e, schwa'], ['ʊə', 'upsilon, schwa'],
  ];

  // Symbols that only appear as options in choice questions.
  const OTHERS = [
    ['ħ', 'h with stroke'], ['ø', 'slashed o'], ['œ', 'o e ligature'], ['ɶ', 'small capital o e ligature'],
    ['ɜ', 'reversed epsilon'], ['ɐ', 'turned a'], ['ɨ', 'barred i'], ['ɘ', 'reversed e'], ['ʂ', 's with right tail'], ['ʐ', 'z with right tail'],
    ['ɲ', 'n with left hook'],
    ['ɱ', 'm with hook'],
    ['ɳ', 'n with right tail'],
    ['ɴ', 'small capital n'],
    ['ʋ', 'v with hook'],
    ['ɔ', 'open o'],
    ['ʏ', 'small capital y'],
    ['ʉ', 'barred u'],
    ['ɵ', 'barred o'],
    ['ɞ', 'closed reversed epsilon'],
    ['ɛ', 'epsilon'],
    ['ɯ', 'turned m'],
    ["ɤ", "ram's horns"],
    ['ɑ', 'script a'],
    ['ɣ', 'gamma'],
    ['ɰ', 'turned m with long leg'],
    ['ʟ', 'small capital l'],
    ['ʁ', 'inverted small capital r'],
    ['ʈ', 't with right tail'],
    ['ɖ', 'd with right tail'],
    ['ɟ', 'barred dotless j'],
    ['ɢ', 'small capital g'],
    ['ʙ', 'small capital b'],
    ['ɸ', 'phi'],
    ['β', 'beta'],
    ['ʀ', 'small capital r'],
    ['ɽ', 'r with right tail'],
    ['ⱱ', 'v with right hook'],
    ['ɻ', 'turned r with right tail'],
    ['ʎ', 'turned y'],
    ['ɭ', 'l with right tail'],
    ['ɬ', 'belted l'],
    ['øʊ', 'slashed o, upsilon'], ['œʏ', 'o e ligature, small capital y'], ['yə', 'y, schwa'],
  ];
  const NAMES = new Map([...CONSONANTS, ...VOWELS, ...OTHERS].map(([k, name]) => [k, name || k]));
  const nameOf = (symbol) => NAMES.get(symbol) || symbol;

  // Can this string be produced by pressing keys? Used by the build script.
  function canType(s) {
    const keys = [...CONSONANTS, ...VOWELS].map(([k]) => k.normalize('NFD'));
    const ok = [true];
    for (let i = 1; i <= s.length; i++) {
      ok[i] = keys.some((k) => i >= k.length && ok[i - k.length] && s.slice(i - k.length, i) === k);
    }
    return ok[s.length];
  }

  function mount(host, input) {
    let history = []; // field contents before each key press, so Delete undoes a whole key
    input.addEventListener('input', () => { history = []; });

    const el = (tag, props, ...kids) => {
      const n = Object.assign(document.createElement(tag), props);
      n.append(...kids);
      return n;
    };
    const button = (text, className, onclick, label) => {
      const b = el('button', { type: 'button', className, onclick, textContent: text });
      if (label) b.setAttribute('aria-label', label);
      return b;
    };
    const grid = (keys) => el('div', { className: 'ipa-grid' }, ...keys.map(([k, name]) =>
      button(k, 'ipa-key', () => { history.push(input.value); input.value += k; }, name || k)));

    const panels = { Consonants: grid(CONSONANTS), Vowels: grid(VOWELS) };
    const tabs = Object.keys(panels).map((name) => button(name, 'tab', () => show(name)));
    function show(name) {
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t.textContent === name)));
      Object.entries(panels).forEach(([n, p]) => { p.hidden = n !== name; });
    }

    const del = button('Delete', 'tab', () => {
      input.value = history.length
        ? history.pop()
        : input.value.normalize('NFD').replace(/\P{M}\p{M}*$/u, '');
    });
    const clear = button('Clear', 'tab', () => { history = []; input.value = ''; });

    host.replaceChildren(
      el('div', { className: 'ipa-bar' }, ...tabs, el('span', { className: 'spacer' }), del, clear),
      ...Object.values(panels));
    // Keep the text field focused when keys are pressed with a mouse or finger.
    host.onmousedown = (e) => e.preventDefault();
    show('Consonants');
  }

  const api = { canType, nameOf, mount };
  if (typeof module !== 'undefined') module.exports = api;
  else root.IpaKeyboard = api;
})(this);
