(function () {
  const { LEVELS, overallLevel, levelAfterMisses } = window.Levels;
  const { matchAnswer, normalise, pickOptions } = window.Match;
  const { PATTERN, dayNumber, randomFrom, questionsFor } = window.Daily;
  const QUESTIONS = window.QUESTIONS;
  const PROMPTS = PATTERN.length;
  const SECONDS = { text: 25, transcribe: 20, choice: 20 }; // per item; also shown on the start screen in index.html
  const SHARE_URL = 'https://speakeasy-slt.uk/speakeasy/';
  const PLAYTEST = new URLSearchParams(location.search).get('playtest') === '1';

  const $ = (id) => document.getElementById(id);
  const el = (tag, className, ...kids) => {
    const n = document.createElement(tag);
    if (className) n.className = className;
    n.append(...kids);
    return n;
  };

  // Colour an element for a level; no level leaves it as plain paper.
  function paint(n, level) {
    n.classList.toggle('level-fill', level >= 0);
    if (level >= 0) {
      n.style.setProperty('--fill', LEVELS[level].colour);
      n.style.setProperty('--on-fill', LEVELS[level].ink);
    }
    return n;
  }
  const levelOf = (round) => (round && round.answer ? round.answer.level : -1);

  let game;            // { questions, rounds, refused }
  let phase = 'start'; // start | ask | reveal | results
  let deadline, ticker, shownAt;
  let options, misses; // for the current IPA question

  const total = () => game.rounds.reduce((n, r) => n + r.points, 0);
  const current = () => game.questions[game.rounds.length];

  function show(name) {
    phase = name;
    shownAt = Date.now();
    ['start', 'ask', 'reveal', 'results'].forEach((s) => { $(s).hidden = s !== name; });
    document.body.dataset.screen = name;
    $('strip').hidden = name !== 'ask' && name !== 'reveal';
    window.scrollTo(0, 0);
  }

  // The row of possible scores, with the one achieved ringed.
  const rating = (level) => LEVELS.map((l, i) =>
    paint(el('span', i === level ? 'ringed' : '', String(l.points)), i));

  const display = (q, a) => (q.input === 'transcribe' ? `/${a.answer}/` : a.answer);

  // The score boxes across the top of the form. `n` is the item on screen.
  function setStatus(n) {
    document.querySelectorAll('.number').forEach((e) => { e.textContent = n; });
    const cell = (label, value, className) => el('span', className, el('small', '', label), value);
    $('strip').replaceChildren(
      el('span', 'sr-only', `Item ${n} of ${PROMPTS}. ${total()} points so far.`),
      ...game.questions.map((_, i) => {
        const c = cell(String(i + 1), i < game.rounds.length ? String(game.rounds[i].points) : '', i + 1 === n ? 'now' : '');
        c.setAttribute('aria-hidden', 'true');
        return paint(c, levelOf(game.rounds[i]));
      }));
    const sum = cell('Total', String(total()), 'sum');
    sum.setAttribute('aria-hidden', 'true');
    $('strip').append(sum);
  }

  // Score profile: one column per item, one row per level, marks joined up.
  function profile() {
    const left = 122, top = 8, dx = 30, dy = 22;
    const x = (i) => left + dx * (i + 0.5);
    const y = (level) => top + dy * (LEVELS.length - 1 - level + 0.5);
    const right = left + dx * PROMPTS;
    const bottom = top + dy * (LEVELS.length + 1);
    const at = game.rounds.map((r, i) => [x(i), y(levelOf(r))]);
    const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    let grid = '', text = '';
    [...LEVELS.map((l) => l.name), 'No score'].forEach((name, i) => {
      const l = LEVELS[i];
      if (l) grid += `<rect x="0" y="${y(i) - dy / 2}" width="${left}" height="${dy}" fill="${l.colour}"/>`;
      text += `<text x="6" fill="${l ? l.ink : '#1d2a2c'}" y="${y(i === LEVELS.length ? -1 : i) + 4}">${name}</text>`;
    });
    for (let i = 0; i <= PROMPTS; i++) grid += line(left + dx * i, top, left + dx * i, bottom);
    for (let i = 0; i <= LEVELS.length + 1; i++) grid += line(0, top + dy * i, right, top + dy * i);
    for (let i = 0; i < PROMPTS; i++) text += `<text x="${x(i)}" y="${bottom + 15}" text-anchor="middle">${i + 1}</text>`;
    const marks = at.map(([a, b]) => line(a - 5, b - 5, a + 5, b + 5) + line(a - 5, b + 5, a + 5, b - 5)).join('');
    $('profile').innerHTML = `<svg viewBox="0 0 ${right + 1} ${bottom + 20}"><g class="grid">${grid}</g>${text}`
      + `<polyline points="${at.map((p) => p.join()).join(' ')}"/><g class="marks">${marks}</g></svg>`;
  }

  const shortDate = (date) => date.toLocaleDateString('en-GB');
  function showDate(date) {
    document.querySelectorAll('.today').forEach((e) => { e.textContent = shortDate(date); });
  }

  /* Today's progress, kept in this browser only and replaced each day. Playtest mode saves nothing. */
  const SAVE_KEY = 'speakeasy-game';
  function save() {
    if (PLAYTEST) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        day: game.day,
        untimed: game.untimed,
        ids: game.questions.map((q) => q.id),
        rounds: game.rounds.map(({ answer, wrong }) => ({ answer: answer && answer.answer, level: answer && answer.level, wrong })),
        item: phase === 'ask' ? { deadline, misses: [...misses] } : null,
      }));
    } catch { /* storage is blocked or full: the game still works, it just isn't saved */ }
  }

  function restore() {
    if (PLAYTEST) return;
    try {
      const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
      const fresh = newGame();
      if (!saved || saved.day !== fresh.day || saved.ids.join() !== fresh.questions.map((q) => q.id).join()) return;
      const rounds = saved.rounds.map(({ answer, level, wrong }, i) => {
        const q = fresh.questions[i];
        const found = answer ? { ...q.answers.find((a) => a.answer === answer), level } : null;
        if (found && !found.answer) throw new Error('answer no longer in the list');
        return { q, answer: found, wrong, points: found ? LEVELS[level].points : 0, options: optionsFor(q, fresh.day) };
      });
      game = { ...fresh, rounds, untimed: !!saved.untimed };
      if (saved.item && (game.untimed || saved.item.deadline > Date.now())) return ask(saved.item);
      // Time ran out while the page was closed.
      if (saved.item) {
        const q = current();
        game.rounds.push({ q, answer: null, points: 0, options: optionsFor(q, game.day) });
        save();
      }
      if (game.rounds.length === PROMPTS) results();
      else if (game.rounds.length) $('play').textContent = `Continue (${game.rounds.length} of ${PROMPTS} done)`;
    } catch { game = undefined; }
  }

  const optionsFor = (q, day) => (q.input === 'choice' ? pickOptions(q, randomFrom(day)) : null);

  function newGame() {
    const date = new Date();
    const day = dayNumber(date);
    return { date, day, questions: questionsFor(day, QUESTIONS), rounds: [], refused: [] };
  }

  function start(untimed = false) {
    // Carry on with today's game if one is part-way through.
    if (!game || game.rounds.length === PROMPTS || game.day !== dayNumber(new Date())) {
      game = { ...newGame(), untimed };
    }
    showDate(game.date);
    ask();
  }

  // `resume` is a saved item whose clock is still running.
  function ask(resume) {
    const q = current();
    const input = $('answer');
    const isWord = q.input === 'transcribe';
    const isChoice = q.input === 'choice';
    options = optionsFor(q, game.day);
    misses = new Set(resume ? resume.misses : []);
    show('ask');
    setStatus(game.rounds.length + 1);
    $('prompt').textContent = q.prompt;
    $('feedback').textContent = '';
    input.value = '';
    input.inputMode = isWord ? 'none' : 'text';
    input.classList.toggle('ipa', isWord);
    $('ipa').hidden = !isWord;
    if (isWord) window.IpaKeyboard.mount($('ipa'), input);
    $('entry').hidden = isChoice;
    $('choices').hidden = !isChoice;
    $('skip').hidden = isChoice;
    $('hint').textContent = isChoice ? 'Your first pick is final.'
      : isWord ? 'Stress marks are optional. Each wrong try drops the score by one level.' : '';
    if (isChoice) {
      $('choices').replaceChildren(...options.map((option) => {
        const b = el('button', '', option.symbol);
        b.type = 'button';
        b.setAttribute('aria-label', window.IpaKeyboard.nameOf(option.symbol));
        b.onclick = () => pick(option);
        return b;
      }));
      $('choices').focus();
    } else input.focus();

    // A deadline on the clock, so switching tabs does not pause the timer.
    clearInterval(ticker);
    $('timer').hidden = game.untimed;
    if (game.untimed) deadline = Infinity;
    else deadline = Math.min(resume ? resume.deadline : Infinity, Date.now() + SECONDS[q.input] * 1000);
    save();
    if (!game.untimed) {
      ticker = setInterval(tick, 100);
      tick();
    }
  }

  function tick() {
    const left = Math.max(0, deadline - Date.now()) / 1000;
    $('seconds').textContent = Math.ceil(left);
    $('bar').style.transform = `scaleX(${left / SECONDS[current().input]})`;
    $('timer').classList.toggle('low', left <= 5);
    if (!left) finish(null);
  }

  function pick(option) {
    // Ignore a double tap that was meant for the Next button.
    if (phase !== 'ask' || Date.now() - shownAt < 400) return;
    if (Date.now() >= deadline) return finish(null);
    finish(option.answer, option.answer ? null : option.symbol);
  }

  function submit(e) {
    e.preventDefault();
    const q = current();
    if (phase !== 'ask' || q.input === 'choice') return;
    if (Date.now() >= deadline) return finish(null);
    const typed = $('answer').value.trim();
    const result = matchAnswer(typed, q);
    if (result.status === 'empty') return;
    if (result.status === 'accepted') {
      return finish(q.input === 'transcribe'
        ? { ...result.answer, level: levelAfterMisses(misses.size) }
        : result.answer);
    }
    misses.add(normalise(typed, q)); // the same wrong try twice only counts once
    save();
    game.refused.push({ prompt: q.prompt, typed });
    const message = q.input === 'transcribe'
      ? `“${typed}” isn't right. A correct answer now scores ${LEVELS[levelAfterMisses(misses.size)].points}.`
      : result.status === 'unclear'
      ? `“${typed}” is close to more than one answer. Check the spelling.`
      : `“${typed}” isn't on the list. Try another.`;
    // Clear first so that the same message twice is still announced.
    $('feedback').textContent = '';
    setTimeout(() => { if (phase === 'ask' && current() === q) $('feedback').textContent = message; }, 30);
    if (q.input === 'text') $('answer').select(); // IPA keys add to the end, so leave that text alone
  }

  // `wrong` is the symbol picked when a choice question is answered incorrectly.
  function finish(answer, wrong) {
    if (phase !== 'ask') return;
    clearInterval(ticker);
    const q = current();
    const points = answer ? LEVELS[answer.level].points : 0;
    game.rounds.push({ q, answer, points, wrong, options });

    show('reveal');
    save();
    setStatus(game.rounds.length);
    $('served-answer').textContent = answer ? display(q, answer) : wrong || 'No response';
    $('served-answer').classList.toggle('ipa', !!(answer || wrong) && q.input !== 'text');
    $('rating').replaceChildren(...rating(answer ? answer.level : -1));
    $('served-prompt').textContent = q.prompt;
    $('served-level').textContent = answer ? LEVELS[answer.level].name : wrong ? 'Not a correct answer' : '';
    paint($('verdict'), answer ? answer.level : -1);
    $('served-points').textContent = `${points} points`;
    $('served-note').textContent = answer ? answer.note || ''
      : q.input === 'transcribe' ? `The answer was ${display(q, q.answers[0])}` : '';
    $('next').textContent = game.rounds.length < PROMPTS ? 'Next item' : 'See results';
    $('next').focus();
  }

  function next() {
    // Ignore a double press of Enter that was meant for the answer.
    if (phase !== 'reveal' || Date.now() - shownAt < 400) return;
    if (game.rounds.length < PROMPTS) ask();
    else results();
  }

  const overallName = () => {
    const level = overallLevel(total(), PROMPTS);
    return level === null ? 'No response' : LEVELS[level].name;
  };

  function results() {
    show('results');
    $('overall').textContent = overallName();
    $('total').textContent = `${total()} / ${PROMPTS * LEVELS[LEVELS.length - 1].points}`;
    paint($('overall').parentNode, overallLevel(total(), PROMPTS) ?? -1);
    profile();
    $('rounds').replaceChildren(...game.rounds.map(({ q, answer, points, wrong, options }, i) => {
      const symbol = (s) => el('span', q.input === 'text' ? '' : 'ipa', s);
      const response = answer ? display(q, answer) : wrong || 'No response';
      const body = el('div', 'item-body',
        el('p', 'prompt', q.prompt),
        el('p', q.input === 'text' || !(answer || wrong) ? 'written' : 'written ipa', response),
        el('p', 'level', answer ? LEVELS[answer.level].name : wrong ? 'Not a correct answer' : ''));
      const number = el('span', 'number', String(i + 1));
      number.setAttribute('aria-hidden', 'true');
      const li = el('li', 'item', number, body,
        paint(el('span', 'mark', String(points), el('span', 'sr-only', ' points')), answer ? answer.level : -1));
      if (q.input === 'transcribe') {
        if (!answer) body.append(el('p', '', 'Answer: ', symbol(display(q, q.answers[0]))));
        return li;
      }
      const possible = options ? options.flatMap((o) => o.answer || []) : q.answers;
      const missed = possible
        .filter((a) => a.level > (answer ? answer.level : -1))
        .sort((a, b) => b.level - a.level);
      if (missed.length) {
        body.append(el('details', '',
          el('summary', '', answer ? `Higher answers you missed (${missed.length})` : `Possible answers (${missed.length})`),
          el('ul', '', ...missed.map((a) =>
            el('li', '', paint(el('span', 'tag', LEVELS[a.level].name), a.level), symbol(a.answer), a.note ? el('small', '', a.note) : '')))));
      }
      return li;
    }));
    $('shared').textContent = '';
    $('was-untimed').hidden = !game.untimed;
    prepareScoresheet();
    $('playtest').hidden = !PLAYTEST;
    $('tomorrow').hidden = PLAYTEST;
    $('refused').textContent = refusedText() || 'None this time.';
    $('overall').focus();
  }

  const refusedText = () => game.refused.map((r) => `${r.prompt}: ${r.typed}`).join('\n');

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      $('shared').textContent = 'Copied.';
    } catch {
      const t = el('textarea', '', text);
      document.body.append(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      $('shared').textContent = ok ? 'Copied.' : 'Could not copy on this browser.';
    }
  }

  const summary = () =>
    `Speakeasy ${shortDate(game.date)}: ${overallName()}, ${total()} points${game.untimed ? ' (untimed)' : ''}`;

  // Drawn as soon as the results show, because phones only open the share menu straight after a tap.
  let scoresheet = null;
  function prepareScoresheet() {
    scoresheet = null;
    $('sheet-image').hidden = true;
    const overall = overallLevel(total(), PROMPTS);
    const mine = game;
    window.Scoresheet.draw({
      date: shortDate(game.date),
      total: total(),
      max: PROMPTS * LEVELS[LEVELS.length - 1].points,
      untimed: game.untimed,
      address: SHARE_URL.replace('https://', '').replace(/\/$/, ''),
      overall: overall === null ? null : LEVELS[overall],
      items: game.rounds.map((r) => ({ points: r.points, level: r.answer ? LEVELS[r.answer.level] : null })),
    }).toBlob((blob) => {
      if (!blob || mine !== game) return;
      const name = `speakeasy-${game.date.getFullYear()}-${String(game.date.getMonth() + 1).padStart(2, '0')}-${String(game.date.getDate()).padStart(2, '0')}.png`;
      scoresheet = new File([blob], name, { type: 'image/png' });
    }, 'image/png');
  }

  async function shareScore() {
    if (!scoresheet) { $('shared').textContent = 'Could not make the picture on this browser. Try Copy as text.'; return; }
    const data = { files: [scoresheet], text: `${summary()}\n${SHARE_URL}` };
    if (navigator.canShare && navigator.canShare(data)) {
      try { return await navigator.share(data); } catch (e) {
        if (e.name === 'AbortError') return; // the player closed the share menu
      }
    }
    // No share menu here: save the picture, and show it so it can be copied or held to save.
    const url = URL.createObjectURL(scoresheet);
    const a = el('a');
    a.href = url;
    a.download = scoresheet.name;
    a.click();
    const img = $('sheet-image');
    if (img.src) URL.revokeObjectURL(img.src);
    img.src = url;
    img.alt = `Score sheet. ${summary()}.`;
    img.hidden = false;
    $('shared').textContent = 'Picture saved to your downloads. You can also copy it from here.';
  }

  function copyScore() {
    copy([
      summary(),
      game.rounds.map((r) => r.points).join(' · '),
      SHARE_URL,
    ].join('\n'));
  }

  $('scale').replaceChildren(...LEVELS.map((l, i) =>
    paint(el('li', '', l.name, el('span', '', `${l.points} points`)), i)));
  showDate(new Date());
  // A page left open overnight picks up the new day's items when it is looked at again.
  document.addEventListener('visibilitychange', () => {
    const waiting = phase === 'start' || phase === 'results';
    if (!document.hidden && waiting && dayNumber(new Date()) !== openedOn) location.reload();
  });
  const openedOn = dayNumber(new Date());

  // A new quiz comes out at the player's own midnight.
  function showNextQuiz() {
    const now = new Date();
    const lines = document.querySelectorAll('.next-quiz');
    if (dayNumber(now) !== openedOn) {
      lines.forEach((p) => {
        if (p.querySelector('a')) return;
        const a = el('a', '', 'Open it');
        a.href = location.href;
        p.replaceChildren('The next quiz is out now. ', a);
      });
      return;
    }
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const minutes = Math.ceil((next - now) / 60000);
    const count = (n, unit) => (n ? `${n} ${unit}${n === 1 ? '' : 's'}` : '');
    const left = [count(Math.floor(minutes / 60), 'hour'), count(minutes % 60, 'minute')].filter(Boolean).join(' ');
    const day = next.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const text = `${day}, 12am (in ${left})`;
    lines.forEach((p) => { p.replaceChildren(el('b', '', 'Next quiz: '), text); });
  }
  showNextQuiz();
  setInterval(showNextQuiz, 5000);
  $('play').onclick = () => start();
  $('untimed').onclick = () => start(true);
  $('again').onclick = () => start(); // the new attempt replaces the saved one
  $('form').onsubmit = submit;
  $('skip').onclick = () => finish(null);
  $('next').onclick = next;
  $('share').onclick = shareScore;
  $('copy').onclick = copyScore;
  $('copy-refused').onclick = () => copy(refusedText());
  restore();
})();
