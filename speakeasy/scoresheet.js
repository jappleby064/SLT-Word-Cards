/* Draws the shareable scoresheet: a square picture in the style of the record form.
   It shows scores only, never answers, so it does not spoil the day's items. */
(function (root) {
  const SIZE = 1080, EDGE = 72, WIDE = SIZE - EDGE * 2;
  const FORM = '#135e5c', INK = '#1d2a2c', LINE = '#9dbab8', PAPER = '#fffefb', TINT = '#e6efee';
  const TEXT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
  const DISPLAY = "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif";

  /* sheet: { date, total, max, untimed, address, overall, items }
     overall and each item's level are a level object, or null for no score. */
  function draw(sheet) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const c = canvas.getContext('2d');
    const write = (s, x, y, font, colour, align = 'left') => {
      c.font = font; c.fillStyle = colour; c.textAlign = align;
      c.fillText(s, x, y);
    };
    const box = (x, y, w, h, fill) => {
      c.fillStyle = fill; c.fillRect(x, y, w, h);
      c.strokeStyle = LINE; c.lineWidth = 3; c.strokeRect(x, y, w, h);
    };

    c.fillStyle = PAPER; c.fillRect(0, 0, SIZE, SIZE);
    write('Speakeasy', EDGE, 148, `700 84px ${DISPLAY}`, FORM);
    write('Score sheet', SIZE - EDGE, 148, `400 38px ${TEXT}`, FORM, 'right');
    c.fillStyle = FORM; c.fillRect(EDGE, 178, WIDE, 9);

    const half = WIDE / 2;
    box(EDGE, 226, half, 150, PAPER);
    box(EDGE + half, 226, half, 150, PAPER);
    write(sheet.untimed ? 'Date (untimed)' : 'Date', EDGE + 28, 276, `400 32px ${TEXT}`, FORM);
    write(sheet.date, EDGE + 28, 342, `600 52px ${TEXT}`, INK);
    write('Total score', EDGE + half + 28, 276, `400 32px ${TEXT}`, FORM);
    write(`${sheet.total} / ${sheet.max}`, EDGE + half + 28, 342, `700 58px ${TEXT}`, INK);

    const top = sheet.overall;
    const ink = top ? top.ink : INK;
    box(EDGE, 376, WIDE, 290, top ? top.colour : PAPER);
    write('Overall level', SIZE / 2, 450, `400 36px ${TEXT}`, ink, 'center');
    write(top ? top.name : 'No response', SIZE / 2, 566, `700 92px ${DISPLAY}`, ink, 'center');

    const w = WIDE / sheet.items.length;
    sheet.items.forEach(({ level, points }, i) => {
      const x = EDGE + w * i;
      box(x, 726, w, 56, TINT);
      write(String(i + 1), x + w / 2, 766, `400 34px ${TEXT}`, FORM, 'center');
      box(x, 782, w, 122, level ? level.colour : PAPER);
      write(String(points), x + w / 2, 862, `700 54px ${TEXT}`, level ? level.ink : INK, 'center');
    });

    write('A daily quiz for speech and language therapists', SIZE / 2, 972, `400 34px ${TEXT}`, INK, 'center');
    write(sheet.address, SIZE / 2, 1026, `600 36px ${TEXT}`, FORM, 'center');
    return canvas;
  }

  root.Scoresheet = { draw };
})(this);
