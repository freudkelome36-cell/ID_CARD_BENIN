/* CardKit — card layouts, card number generator, Code 39 barcode, PDF builder.
   No dependencies. Everything is drawn on <canvas> so the preview and the exports are identical. */
(function () {
  'use strict';

  const FONT = '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
  const MONO = 'Consolas, "Courier New", monospace';
  const GREEN = '#008751', YELLOW = '#FCD116', RED = '#E8112D';
  const INK = '#0e1a13', MUTE = '#5b6b62', PHC = '#b9c4bc';

  const MINISTRIES = {
    mp: 'Ministère des Enseignements Maternel et Primaire',
    sec: 'Ministère des Enseignements Secondaire, Technique et de la Formation Professionnelle',
    sup: 'Ministère de l’Enseignement Supérieur et de la Recherche Scientifique'
  };

  /* Each format decides the layout AND which fields the student has to fill in. */
  const FORMATS = [
    { id: 'classic', name: 'Classique', desc: 'Photo à gauche, mise en page sobre', orient: 'h', style: 'classic', photo: 'left',
      fields: ['nom', 'prenoms', 'naissance', 'lieu', 'sexe', 'classe', 'year', 'matricule'] },
    { id: 'essentiel', name: 'Essentiel', desc: 'Photo à droite, informations de base', orient: 'h', style: 'classic', photo: 'right',
      fields: ['nom', 'prenoms', 'naissance', 'lieu', 'classe', 'year'] },
    { id: 'moderne', name: 'Moderne', desc: 'Bandeau coloré, photo en relief', orient: 'h', style: 'modern', photo: 'left',
      fields: ['nom', 'prenoms', 'naissance', 'lieu', 'sexe', 'classe', 'year', 'matricule', 'validite'] },
    { id: 'portrait', name: 'Portrait complet', desc: 'Format vertical avec contact d’urgence', orient: 'v', style: 'portrait', photo: 'center',
      fields: ['nom', 'prenoms', 'naissance', 'lieu', 'sexe', 'classe', 'year', 'matricule', 'validite', 'adresse', 'urgenceNom', 'urgenceTel', 'sang'] }
  ];

  const SAMPLE = {
    school: 'Collège d’Enseignement Général', schoolAddress: 'Cotonou, Bénin', schoolPhone: '+229 01 00 00 00 00', level: 'sec',
    nom: 'Adjovi', prenoms: 'Marie-Claire', naissance: '2008-05-12', lieu: 'Cotonou', sexe: 'F', classe: '3ème',
    year: '2026-2027', matricule: '', validite: '2027-07-31', adresse: 'Cotonou', urgenceNom: 'Parent', urgenceTel: '+229 01 00 00 00 00', sang: 'O+'
  };

  /* ---------- tiny helpers ---------- */
  const sizeOf = f => (f.orient === 'v' ? { W: 638, H: 1012 } : { W: 1012, H: 638 });
  const ok = i => !!(i && i.complete && i.naturalWidth > 0);
  const fmtDate = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
  const sexLabel = s => (s === 'M' ? 'Masculin' : s === 'F' ? 'Féminin' : '');

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  const font = (c, size, weight, italic, fam) => { c.font = `${italic ? 'italic ' : ''}${weight || 400} ${size}px ${fam || FONT}`; };
  const noLS = c => { if ('letterSpacing' in c) c.letterSpacing = '0px'; };

  function text(c, s, x, y, o) {
    o = o || {};
    if (s === undefined || s === null || s === '') return 0;
    s = String(s);
    let size = o.size || 20; const w = o.weight || 400;
    c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = o.color || INK; noLS(c);
    font(c, size, w, o.italic, o.fam);
    if (o.maxW) {
      const min = o.min || Math.round(size * 0.62);
      while (size > min && c.measureText(s).width > o.maxW) { size--; font(c, size, w, o.italic, o.fam); }
      if (c.measureText(s).width > o.maxW) {
        while (s.length > 1 && c.measureText(s + '…').width > o.maxW) s = s.slice(0, -1);
        s = s.trimEnd() + '…';
      }
    }
    if (o.ls && 'letterSpacing' in c) c.letterSpacing = o.ls + 'px';
    c.fillText(s, x, y);
    const m = c.measureText(s).width; noLS(c); return m;
  }

  function wrapLines(c, s, maxW, maxLines, size, weight, italic) {
    noLS(c); font(c, size, weight, italic);
    const words = String(s).split(/\s+/).filter(Boolean); const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (!cur || c.measureText(t).width <= maxW) cur = t; else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) {
      lines.length = maxLines; let l = lines[maxLines - 1];
      while (l.length > 1 && c.measureText(l + '…').width > maxW) l = l.slice(0, -1);
      lines[maxLines - 1] = l.trimEnd() + '…';
    }
    return lines;
  }

  function contain(c, img, x, y, w, h, ax) {
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    const dx = ax === 'right' ? x + w - iw : ax === 'left' ? x : x + (w - iw) / 2;
    c.drawImage(img, dx, y + (h - ih) / 2, iw, ih);
  }
  function cover(c, img, x, y, w, h, r) {
    c.save(); rr(c, x, y, w, h, r); c.clip();
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s, ih = img.naturalHeight * s;
    c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); c.restore();
  }

  function tricolor(c, x, y, w, h) {
    const t = w / 3;
    c.fillStyle = GREEN; c.fillRect(x, y, t + 1, h);
    c.fillStyle = YELLOW; c.fillRect(x + t, y, t + 1, h);
    c.fillStyle = RED; c.fillRect(x + 2 * t, y, t, h);
  }

  function photoBox(c, img, x, y, w, h, acc, lifted) {
    c.save();
    if (lifted) { c.shadowColor = 'rgba(0,0,0,.28)'; c.shadowBlur = 18; c.shadowOffsetY = 6; c.fillStyle = '#fff'; rr(c, x - 8, y - 8, w + 16, h + 16, 14); c.fill(); }
    c.restore();
    if (ok(img)) cover(c, img, x, y, w, h, 8);
    else {
      c.fillStyle = '#e3e9e4'; rr(c, x, y, w, h, 8); c.fill();
      c.fillStyle = '#c3cec6'; c.beginPath(); c.arc(x + w / 2, y + h * 0.38, w * 0.17, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(x + w / 2, y + h * 0.84, w * 0.33, h * 0.25, 0, Math.PI, 0); c.fill();
      text(c, 'PHOTO', x + w / 2, y + h - 14, { size: 14, weight: 700, color: '#9aa9a0', align: 'center', ls: 2 });
    }
    c.strokeStyle = lifted ? '#fff' : acc; c.lineWidth = lifted ? 0 : 3;
    if (!lifted) { rr(c, x, y, w, h, 8); c.stroke(); }
  }

  /* ---------- shared header pieces ---------- */
  function republic(c, d, x, y, fg, k) {
    text(c, 'RÉPUBLIQUE DU BÉNIN', x, y, { size: 27 * k, weight: 800, color: fg, maxW: 400 * k });
    text(c, 'Fraternité – Justice – Travail', x, y + 27 * k, { size: 16 * k, italic: true, color: fg });
    const t = MINISTRIES[d.level];
    if (t) {
      const lines = wrapLines(c, t, 410 * k, 2, 13 * k, 500);
      lines.forEach((l, i) => text(c, l, x, y + 50 * k + i * 16 * k, { size: 13 * k, weight: 500, color: fg, maxW: 430 * k }));
    }
  }

  /* Right-aligned block: school name + school logo (the only thing besides the emblem in the header). */
  function schoolBlock(c, d, I, x1, y, logoS, maxW, fg, ph, plate) {
    let xr = x1;
    if (ok(I.logo)) {
      if (plate) { c.fillStyle = '#fff'; rr(c, x1 - logoS - 6, y - 6, logoS + 12, logoS + 12, 14); c.fill(); }
      contain(c, I.logo, x1 - logoS, y, logoS, logoS, 'center');
      xr = x1 - logoS - (plate ? 22 : 16);
    }
    let name = d.school, col = fg;
    if (!name && ph) { name = 'NOM DE L’ÉTABLISSEMENT'; col = plate ? 'rgba(255,255,255,.6)' : PHC; }
    if (!name) return;
    const size = 22;
    const lines = wrapLines(c, name.toUpperCase(), maxW, 3, size, 800);
    const lh = 27, total = lines.length * lh;
    let ty = y + logoS / 2 - total / 2 + size - 3;
    lines.forEach((l, i) => text(c, l, xr, ty + i * lh, { size, weight: 800, color: col, align: 'right', maxW }));
  }

  function rowsDraw(c, list, x0, x1, y, step, ph) {
    list.forEach(row => {
      const cw = (x1 - x0) / row.length;
      row.forEach((f, i) => {
        const x = x0 + i * cw;
        let v = f.v, col = INK;
        if (!v) { if (!ph) return; v = f.ph || '—'; col = PHC; }
        text(c, f.l, x, y, { size: 14, weight: 600, color: MUTE });
        const sz = f.size || 24;
        text(c, v, x, y + sz + 2, { size: sz, weight: 700, color: col, maxW: cw - 14, fam: f.mono ? MONO : undefined });
      });
      y += step;
    });
    return y;
  }

  function sigDraw(c, I, x, y, w, h, ph) {
    text(c, 'Signature du titulaire', x, y - 8, { size: 14, weight: 600, color: MUTE });
    if (ok(I.signature)) contain(c, I.signature, x, y, w, h, 'left');
    else if (ph) text(c, 'Signature', x + 6, y + h / 2 + 6, { size: 22, italic: true, color: PHC });
    c.strokeStyle = '#9aa9a0'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y + h + 2); c.lineTo(x + w, y + h + 2); c.stroke();
  }

  /* ---------- horizontal front ---------- */
  function frontH(c, x, num) {
    const { fmt, d, I, acc, ph } = x; const W = 1012, H = 638;
    const modern = fmt.style === 'modern', right = fmt.photo === 'right';
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    if (ok(I.emblem)) { c.save(); c.globalAlpha = 0.05; contain(c, I.emblem, W / 2 - 160, H / 2 - 150, 330, 330); c.restore(); }
    let fg = INK;
    if (modern) { c.fillStyle = acc; c.fillRect(0, 0, W, 150); fg = '#fff'; c.fillStyle = '#fff'; rr(c, 22, 14, 116, 116, 14); c.fill(); }
    else tricolor(c, 0, 140, W, 8);
    if (ok(I.emblem)) contain(c, I.emblem, modern ? 28 : 30, modern ? 20 : 20, modern ? 104 : 100, modern ? 104 : 100, 'center');
    republic(c, d, 152, 56, fg, 1);
    schoolBlock(c, d, I, W - 30, 24, 100, 330, fg, ph, modern);

    const pw = 224, pht = 299, py = modern ? 164 : 172, px = right ? W - 36 - pw : 36;
    const x0 = right ? 36 : px + pw + 34, x1 = right ? px - 34 : W - 36;
    photoBox(c, I.photo, px, py, pw, pht, acc, modern);
    text(c, 'CARTE D’IDENTITÉ SCOLAIRE', x0, 188, { size: 22, weight: 800, color: acc, ls: 1, maxW: x1 - x0 });

    const has = k => fmt.fields.includes(k);
    const birth = fmtDate(d.naissance) + (has('lieu') && d.lieu ? ' à ' + d.lieu : '');
    const R = [
      [{ l: 'Nom', v: (d.nom || '').toUpperCase(), ph: 'NOM', size: 30 }],
      [{ l: 'Prénoms', v: d.prenoms, ph: 'Prénoms', size: 26 }],
      [{ l: has('lieu') ? 'Né(e) le, à' : 'Né(e) le', v: birth, ph: 'JJ/MM/AAAA' }]
    ];
    const r3 = [];
    if (has('sexe')) r3.push({ l: 'Sexe', v: sexLabel(d.sexe), ph: '—' });
    r3.push({ l: 'Classe', v: d.classe, ph: 'Classe' }, { l: 'Année scolaire', v: d.year, ph: '2026-2027' });
    R.push(r3);
    const r4 = [{ l: 'N° de carte', v: num, mono: true, ph: '—', size: 22 }];
    if (has('matricule') && (d.matricule || ph)) r4.push({ l: 'Matricule', v: d.matricule, ph: '—' });
    R.push(r4);
    rowsDraw(c, R, x0, x1, 226, 56, ph);

    sigDraw(c, I, x0, 528, Math.min(330, x1 - x0), 70, ph);
    if (has('validite') && (d.validite || ph)) {
      const vy = py + pht + 34;
      text(c, 'Valable jusqu’au', px, vy, { size: 14, weight: 600, color: MUTE });
      text(c, fmtDate(d.validite) || 'JJ/MM/AAAA', px, vy + 26, { size: 22, weight: 700, color: d.validite ? INK : PHC });
    }
    c.fillStyle = acc; c.fillRect(0, H - 14, W, 14);
  }

  /* ---------- vertical front ---------- */
  function frontV(c, x, num) {
    const { fmt, d, I, acc, ph } = x; const W = 638, H = 1012;
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    if (ok(I.emblem)) { c.save(); c.globalAlpha = 0.05; contain(c, I.emblem, W / 2 - 200, H / 2 - 160, 400, 400); c.restore(); }
    if (ok(I.emblem)) contain(c, I.emblem, 24, 16, 90, 90, 'center');
    republic(c, d, 130, 46, INK, 0.78);
    tricolor(c, 0, 124, W, 8);

    // school block: logo + name (left aligned, under the header)
    let tx = 28;
    if (ok(I.logo)) { contain(c, I.logo, 28, 150, 84, 84, 'center'); tx = 128; }
    let nm = d.school, col = INK;
    if (!nm && ph) { nm = 'NOM DE L’ÉTABLISSEMENT'; col = PHC; }
    if (nm) {
      const lines = wrapLines(c, nm.toUpperCase(), W - tx - 28, 3, 22, 800);
      const lh = 27, ty = 150 + 42 - (lines.length * lh) / 2 + 19;
      lines.forEach((l, i) => text(c, l, tx, ty + i * lh, { size: 22, weight: 800, color: col, maxW: W - tx - 28 }));
    }
    c.fillStyle = acc; c.fillRect(28, 250, W - 56, 3);
    text(c, 'CARTE D’IDENTITÉ SCOLAIRE', W / 2, 288, { size: 22, weight: 800, color: acc, align: 'center', ls: 1, maxW: W - 56 });

    const pw = 220, pht = 293, px = (W - pw) / 2, py = 306;
    photoBox(c, I.photo, px, py, pw, pht, acc, false);

    const nomV = (d.nom || '').toUpperCase();
    if (nomV) text(c, nomV, W / 2, 646, { size: 32, weight: 800, align: 'center', maxW: W - 60 });
    else if (ph) text(c, 'NOM', W / 2, 646, { size: 32, weight: 800, align: 'center', color: PHC });
    if (d.prenoms) text(c, d.prenoms, W / 2, 682, { size: 26, weight: 600, align: 'center', maxW: W - 60 });
    else if (ph) text(c, 'Prénoms', W / 2, 682, { size: 26, weight: 600, align: 'center', color: PHC });

    const R = [
      [{ l: 'Né(e) le', v: fmtDate(d.naissance), ph: 'JJ/MM/AAAA' }, { l: 'Lieu de naissance', v: d.lieu, ph: '—' }],
      [{ l: 'Sexe', v: sexLabel(d.sexe), ph: '—' }, { l: 'Classe', v: d.classe, ph: 'Classe' }],
      [{ l: 'Année scolaire', v: d.year, ph: '2026-2027' }, { l: 'Matricule', v: d.matricule, ph: '—' }],
      [{ l: 'N° de carte', v: num, mono: true, ph: '—', size: 20 }, { l: 'Valable jusqu’au', v: fmtDate(d.validite), ph: 'JJ/MM/AAAA' }]
    ];
    rowsDraw(c, R, 40, W - 40, 724, 52, ph);
    sigDraw(c, I, 40, 946, 300, 42, ph);
    c.fillStyle = acc; c.fillRect(0, H - 12, W, 12);
  }

  /* ---------- Code 39 barcode (no library needed) ---------- */
  const C39 = {
    '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000', '4': '000110001', '5': '100110000', '6': '001110000',
    '7': '000100101', '8': '100100100', '9': '001100100', A: '100001001', B: '001001001', C: '101001000', D: '000011001',
    E: '100011000', F: '001011000', G: '000001101', H: '100001100', I: '001001100', J: '000011100', K: '100000011',
    L: '001000011', M: '101000010', N: '000010011', O: '100010010', P: '001010010', Q: '000000111', R: '100000110',
    S: '001000110', T: '000010110', U: '110000001', V: '011000001', W: '111000000', X: '010010001', Y: '110010000',
    Z: '011010000', '-': '010000101', '.': '110000100', ' ': '011000100', '*': '010010100'
  };
  function barcode(c, s, x, y, w, h) {
    const str = '*' + s.toUpperCase() + '*', wide = 3;
    const total = str.length * (6 + 3 * wide + 1) - 1;
    const u = Math.min(w / total, 3.2); let cx = x + (w - total * u) / 2;
    c.fillStyle = '#000';
    for (const ch of str) {
      const p = C39[ch]; if (!p) continue;
      for (let i = 0; i < 9; i++) { const bw = (p[i] === '1' ? wide : 1) * u; if (i % 2 === 0) c.fillRect(cx, y, bw, h); cx += bw; }
      cx += u;
    }
  }

  /* ---------- back side (all formats) ---------- */
  function back(c, x, num) {
    const { fmt, d, I, acc, ph } = x; const { W, H } = sizeOf(fmt); const v = W < H;
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
    tricolor(c, 0, 0, W, 12);
    if (ok(I.emblem)) contain(c, I.emblem, 28, 28, 70, 70, 'center');
    text(c, 'RÉPUBLIQUE DU BÉNIN', 112, 58, { size: v ? 20 : 22, weight: 800, maxW: W - 112 - (ok(I.logo) ? 120 : 40) });
    text(c, 'CARTE D’IDENTITÉ SCOLAIRE', 112, 84, { size: 15, weight: 700, color: acc, ls: 1 });
    if (ok(I.logo)) contain(c, I.logo, W - 28 - 70, 28, 70, 70, 'right');
    c.fillStyle = '#d3dcd5'; c.fillRect(28, 112, W - 56, 2);

    const items = [];
    items.push(['Établissement', d.school || (ph ? 'Nom de l’établissement' : ''), 'L']);
    items.push(['Adresse', d.schoolAddress, 'L']);
    items.push(['Téléphone', d.schoolPhone, 'L']);
    items.push(['Adresse de l’élève', d.adresse, 'R']);
    items.push(['Personne à prévenir', [d.urgenceNom, d.urgenceTel].filter(Boolean).join(' · '), 'R']);
    items.push(['Groupe sanguin', d.sang, 'R']);
    const shown = items.filter(i => i[1] && (i[2] === 'L' || fmt.fields.some(f => ['adresse', 'urgenceNom', 'urgenceTel', 'sang'].includes(f))));
    if (!v) {
      const cols = { L: { x: 40, w: 430, y: 150 }, R: { x: 520, w: 450, y: 150 } };
      shown.forEach(i => {
        const col = cols[i[2]];
        text(c, i[0], col.x, col.y, { size: 14, weight: 600, color: MUTE });
        const lines = wrapLines(c, i[1], col.w, 2, 22, 700);
        lines.forEach((l, k) => text(c, l, col.x, col.y + 26 + k * 26, { size: 22, weight: 700, maxW: col.w }));
        col.y += 28 + Math.max(1, lines.length) * 26 + 14;
      });
    } else {
      let y = 152;
      shown.forEach(i => {
        text(c, i[0], 40, y, { size: 14, weight: 600, color: MUTE });
        const lines = wrapLines(c, i[1], W - 80, 2, 22, 700);
        lines.forEach((l, k) => text(c, l, 40, y + 26 + k * 26, { size: 22, weight: 700, maxW: W - 80 }));
        y += 28 + lines.length * 26 + 14;
      });
    }
    const by = v ? H - 300 : H - 215;
    if (num) {
      barcode(c, num, 60, by, W - 120, v ? 110 : 90);
      text(c, num, W / 2, by + (v ? 110 : 90) + 32, { size: 22, weight: 700, align: 'center', fam: MONO, ls: 2 });
    } else if (ph) text(c, 'Le code-barres apparaît ici', W / 2, by + 50, { size: 18, align: 'center', color: PHC });
    text(c, 'Carte strictement personnelle. Si elle est trouvée, merci de la rapporter à l’établissement.',
      W / 2, H - 38, { size: v ? 13 : 14, color: MUTE, align: 'center', maxW: W - 60 });
    c.fillStyle = acc; c.fillRect(0, H - 14, W, 14);
  }

  /* ---------- public render ---------- */
  function render(canvas, x, side, o) {
    o = o || {};
    const { W, H } = sizeOf(x.fmt); const s = o.scale || 1;
    canvas.width = Math.round(W * s); canvas.height = Math.round(H * s);
    const c = canvas.getContext('2d');
    c.setTransform(s, 0, 0, s, 0, 0); c.imageSmoothingQuality = 'high';
    const xx = Object.assign({}, x, { ph: !!o.ph });
    const num = x.number || (xx.ph ? 'BJ-26-XXX-000000-0' : '');
    if (side === 'back') back(c, xx, num);
    else if (x.fmt.orient === 'v') frontV(c, xx, num);
    else frontH(c, xx, num);
  }

  /* ---------- card number: BJ-YY-SCH-123456-C ---------- */
  const ALPH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const STOP = new Set(['DE', 'DU', 'DES', 'LA', 'LE', 'LES', 'D', 'L', 'ET', 'AU', 'AUX', 'EN']);
  const strip = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  function checkChar(s) { let sum = 0; for (let i = 0; i < s.length; i++) sum += ALPH.indexOf(s[i]) * (i + 1); return ALPH[sum % 36]; }
  function schoolCode(name) {
    const words = strip(name).replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !STOP.has(w));
    if (!words.length) return 'XXX';
    let code = words.length >= 3 ? words.slice(0, 3).map(w => w[0]).join('') : words.join('').slice(0, 3);
    return (code + 'XXX').slice(0, 3);
  }
  function yearYY(y) { const m = /(\d{4})/.exec(y || ''); const n = m ? +m[1] : new Date().getFullYear(); return String(n).slice(-2); }
  function newSerial(taken) {
    const set = new Set(taken || []);
    for (let t = 0; t < 50; t++) {
      const a = new Uint32Array(1); (window.crypto || window.msCrypto).getRandomValues(a);
      const s = String(a[0] % 1000000).padStart(6, '0');
      if (!set.has(s)) return s;
    }
    return String(Date.now() % 1000000).padStart(6, '0');
  }
  function cardNumber(st) {
    if (!st.serial) return '';
    const yy = yearYY(st.data.year), sch = schoolCode(st.data.school);
    return `BJ-${yy}-${sch}-${st.serial}-${checkChar(yy + sch + st.serial)}`;
  }
  function verifyNumber(n) {
    const m = /^BJ-(\d{2})-([A-Z0-9]{3})-(\d{6})-([0-9A-Z])$/.exec(n || '');
    return !!m && checkChar(m[1] + m[2] + m[3]) === m[4];
  }

  /* ---------- PDF (A4, real card size, front + back) ---------- */
  const pdfText = s => strip(s).replace(/[()\\]/g, ' ').replace(/[^\x20-\x7E]/g, '');
  function buildPdf(front, backImg, vertical, title) {
    const enc = new TextEncoder(), chunks = [], offs = []; let off = 0;
    const push = b => { chunks.push(b); off += b.length; };
    const str = s => push(enc.encode(s));
    const PW = 595.28, PH = 841.89, mm = 2.83465;
    const cw = (vertical ? 54 : 85.6) * mm, ch = (vertical ? 85.6 : 54) * mm;
    let p1, p2;
    if (vertical) { const g = 40, x = (PW - (2 * cw + g)) / 2; p1 = { x, y: PH - 150 - ch }; p2 = { x: x + cw + g, y: PH - 150 - ch }; }
    else { const x = (PW - cw) / 2; p1 = { x, y: PH - 150 - ch }; p2 = { x, y: PH - 150 - ch - 60 - ch }; }
    let cs = '0.5 w 0.55 G\n';
    [[p1, 'Im1'], [p2, 'Im2']].forEach(([p, n]) => {
      cs += `q ${cw.toFixed(2)} 0 0 ${ch.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)} cm /${n} Do Q\n`;
      cs += `${(p.x - 1).toFixed(2)} ${(p.y - 1).toFixed(2)} ${(cw + 2).toFixed(2)} ${(ch + 2).toFixed(2)} re S\n`;
    });
    const T = (t, x, y, sz) => `BT /F1 ${sz} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${pdfText(t)}) Tj ET\n`;
    cs += T(title || 'Carte d identite scolaire', 56, PH - 70, 15);
    cs += T('Imprimez a 100 % (taille reelle 85,6 x 54 mm), puis decoupez suivant le cadre.', 56, PH - 90, 9);
    cs += T('Recto', p1.x, p1.y + ch + 8, 9); cs += T('Verso', p2.x, p2.y + ch + 8, 9);

    str('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 10]));
    const obj = (n, body) => { offs[n] = off; str(`${n} 0 obj\n${body}\nendobj\n`); };
    const img = (n, im) => {
      offs[n] = off;
      str(`${n} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`);
      push(im.bytes); str('\nendstream\nendobj\n');
    };
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im1 5 0 R /Im2 6 0 R >> /Font << /F1 7 0 R >> >> /Contents 4 0 R >>`);
    obj(4, `<< /Length ${enc.encode(cs).length} >>\nstream\n${cs}endstream`);
    img(5, front); img(6, backImg);
    obj(7, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const xo = off;
    str('xref\n0 8\n0000000000 65535 f \n');
    for (let n = 1; n <= 7; n++) str(String(offs[n]).padStart(10, '0') + ' 00000 n \n');
    str(`trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xo}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.CardKit = { FORMATS, MINISTRIES, SAMPLE, sizeOf, render, cardNumber, newSerial, verifyNumber, schoolCode, buildPdf, strip };
})();
