/* App — wizard, form, photo (gallery + guided camera), signature pad, preview, PDF / image export, history. */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const Kit = window.CardKit;

  const DRAFT_KEY = 'cs_draft_v1', HIST_KEY = 'cs_history_v1', ISSUED_KEY = 'cs_issued_v1';
  const ACCENTS = [['#008751', 'Vert'], ['#1f4fbf', 'Bleu'], ['#8d1b3d', 'Bordeaux'], ['#c2510c', 'Orange'], ['#222b33', 'Anthracite']];

  const FIELDS = {
    nom: { label: 'Nom', req: true, ph: 'ex. ADJOVI', auto: 'family-name' },
    prenoms: { label: 'Prénoms', req: true, ph: 'ex. Marie-Claire', auto: 'given-name' },
    naissance: { label: 'Date de naissance', type: 'date', req: true, auto: 'bday' },
    lieu: { label: 'Lieu de naissance', ph: 'ex. Cotonou' },
    sexe: { label: 'Sexe', type: 'select', options: [['', 'Choisir…'], ['M', 'Masculin'], ['F', 'Féminin']] },
    classe: { label: 'Classe / filière', req: true, ph: 'ex. 3ème, Tle D, Licence 2' },
    year: { label: 'Année scolaire', req: true, ph: '2026-2027' },
    matricule: { label: 'Matricule (si vous en avez un)', ph: '' },
    validite: { label: 'Valable jusqu’au', type: 'date' },
    adresse: { label: 'Adresse de l’élève', ph: 'Quartier, ville', auto: 'street-address' },
    urgenceNom: { label: 'Personne à prévenir', ph: 'Nom du parent ou tuteur' },
    urgenceTel: { label: 'Téléphone d’urgence', type: 'tel', ph: '+229 …', auto: 'tel' },
    sang: { label: 'Groupe sanguin', type: 'select', options: [['', 'Choisir…'], ['A+', 'A+'], ['A-', 'A-'], ['B+', 'B+'], ['B-', 'B-'], ['AB+', 'AB+'], ['AB-', 'AB-'], ['O+', 'O+'], ['O-', 'O-']] }
  };
  const SCHOOL = {
    school: { label: 'Nom de l’établissement', req: true, ph: 'ex. CEG Gbégamey' },
    schoolAddress: { label: 'Ville / adresse', ph: 'ex. Cotonou, Bénin' },
    schoolPhone: { label: 'Téléphone de l’établissement', type: 'tel', ph: '+229 …' },
    level: { label: 'Ministère de tutelle (facultatif)', type: 'select', options: [['', 'Ne pas afficher'], ['mp', 'Maternel et Primaire'], ['sec', 'Secondaire, Technique et Formation professionnelle'], ['sup', 'Enseignement Supérieur']] }
  };

  function defaultYear() { const n = new Date(), y = n.getFullYear(); return n.getMonth() >= 7 ? `${y}-${y + 1}` : `${y - 1}-${y}`; }
  function blank() {
    return { format: 'classic', accent: '#008751', serial: '', photo: '', logo: '', signature: '', strokes: [],
      data: { school: '', schoolAddress: '', schoolPhone: '', level: '', nom: '', prenoms: '', naissance: '', lieu: '', sexe: '', classe: '', year: defaultYear(), matricule: '', validite: '', adresse: '', urgenceNom: '', urgenceTel: '', sang: '' } };
  }

  let state = blank(), side = 'front', step = 1, imgType = 'png';
  const imgs = { emblem: null, photo: null, logo: null, signature: null };

  /* ---------- storage ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  let saveT = 0;
  function save() { clearTimeout(saveT); saveT = setTimeout(() => store.set(DRAFT_KEY, state), 300); }

  /* ---------- helpers ---------- */
  const fmtOf = () => Kit.FORMATS.find(f => f.id === state.format) || Kit.FORMATS[0];
  function toast(msg, tone) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show ' + (tone || '');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200);
  }
  function loadImg(key, src) {
    if (!src) { imgs[key] = null; render(); return; }
    const i = new Image(); i.onload = () => { imgs[key] = i; render(); if (key === 'emblem') drawThumbs(); };
    i.src = src;
  }
  function loadEmblem() {
    const i = new Image();
    i.onload = () => { imgs.emblem = i; render(); drawThumbs(); };
    i.onerror = () => { const j = new Image(); j.onload = () => { imgs.emblem = j; render(); drawThumbs(); }; j.src = 'assets/emblem.svg'; };
    i.src = 'assets/emblem.png';
  }
  function slug(s) { return Kit.strip(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function ensureSerial() {
    if (state.serial) return;
    state.serial = Kit.newSerial(store.get(ISSUED_KEY, []));
  }
  function ctxObj() { return { fmt: fmtOf(), d: state.data, I: imgs, acc: state.accent, number: Kit.cardNumber(state) }; }

  /* ---------- rendering ---------- */
  let raf = 0;
  function render() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      Kit.render($('#card'), ctxObj(), side, { ph: true, scale: 1 });
      $('#cardNo').value = Kit.cardNumber(state) || 'Généré dès que le nom de l’établissement est saisi';
    });
  }
  function drawThumbs() {
    $$('#formats canvas').forEach(cv => {
      const fmt = Kit.FORMATS.find(f => f.id === cv.dataset.id);
      const { W } = Kit.sizeOf(fmt);
      const x = { fmt, d: Kit.SAMPLE, I: { emblem: imgs.emblem, photo: null, logo: null, signature: null }, acc: state.accent, number: 'BJ-26-CEG-123456-X' };
      Kit.render(cv, x, 'front', { ph: false, scale: 440 / W });
    });
  }

  /* ---------- step 1: formats + colours ---------- */
  function buildFormats() {
    const box = $('#formats'); box.innerHTML = '';
    Kit.FORMATS.forEach(f => {
      const l = document.createElement('label'); l.className = 'fmt';
      l.innerHTML = '<input type="radio" name="fmt"><canvas></canvas><strong></strong><small></small>';
      const inp = $('input', l); inp.value = f.id; inp.checked = f.id === state.format;
      $('canvas', l).dataset.id = f.id; $('strong', l).textContent = f.name; $('small', l).textContent = f.desc;
      inp.addEventListener('change', () => { state.format = f.id; save(); buildForm(); render(); });
      box.appendChild(l);
    });
    const sw = $('#swatches'); sw.innerHTML = '';
    ACCENTS.forEach(([c, n]) => {
      const l = document.createElement('label'); l.className = 'sw'; l.style.background = c; l.title = n;
      l.innerHTML = '<input type="radio" name="acc">'; const i = $('input', l); i.value = c; i.checked = state.accent === c; i.setAttribute('aria-label', n);
      i.addEventListener('change', () => setAccent(c)); sw.appendChild(l);
    });
    const cu = document.createElement('label'); cu.className = 'sw custom'; cu.title = 'Autre couleur';
    cu.innerHTML = '<input type="color" aria-label="Autre couleur">'; $('input', cu).value = state.accent;
    $('input', cu).addEventListener('input', e => setAccent(e.target.value)); sw.appendChild(cu);
    drawThumbs();
  }
  function setAccent(c) { state.accent = c; save(); render(); drawThumbs(); }

  /* ---------- step 2: form ---------- */
  function fieldEl(key, def) {
    const wrap = document.createElement('div'); wrap.className = 'field';
    const id = 'f_' + key;
    const lab = document.createElement('label'); lab.htmlFor = id; lab.textContent = def.label;
    if (def.req) { const s = document.createElement('i'); s.textContent = ' *'; lab.appendChild(s); }
    let inp;
    if (def.type === 'select') {
      inp = document.createElement('select');
      def.options.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; inp.appendChild(o); });
    } else { inp = document.createElement('input'); inp.type = def.type || 'text'; if (def.ph) inp.placeholder = def.ph; if (def.auto) inp.autocomplete = def.auto; }
    inp.id = id; inp.dataset.key = key; inp.value = state.data[key] || ''; if (def.req) inp.required = true;
    wrap.append(lab, inp); return wrap;
  }
  function buildForm() {
    const fs = $('#formSchool'); fs.innerHTML = '';
    Object.keys(SCHOOL).forEach(k => fs.appendChild(fieldEl(k, SCHOOL[k])));
    const st = $('#formStudent'); st.innerHTML = '';
    fmtOf().fields.forEach(k => st.appendChild(fieldEl(k, FIELDS[k])));
  }
  function onField(e) {
    const k = e.target.dataset && e.target.dataset.key; if (!k) return;
    state.data[k] = e.target.value;
    if ((k === 'school' || k === 'nom') && state.data.school && !state.serial) ensureSerial();
    save(); render();
  }

  /* ---------- photo ---------- */
  function setPhoto(canvas, msg) {
    state.photo = canvas.toDataURL('image/jpeg', 0.92); save(); loadImg('photo', state.photo); photoUI(msg);
  }
  function photoUI(msg) {
    const th = $('#photoThumb'), m = $('#photoMsg');
    th.innerHTML = '';
    if (state.photo) {
      const i = new Image(); i.src = state.photo; i.alt = 'Votre photo'; th.appendChild(i);
      m.textContent = msg || 'Photo enregistrée avec succès.'; m.className = 'photo-msg ok'; $('#photoRemove').hidden = false;
    } else {
      th.innerHTML = '<span>Aucune photo</span>'; m.textContent = 'Ajoutez une photo de face, visage découvert, sur fond clair.'; m.className = 'photo-msg'; $('#photoRemove').hidden = true;
    }
  }
  function tab(which) {
    const cam = which === 'cam';
    $('#tabGallery').setAttribute('aria-selected', String(!cam)); $('#tabCam').setAttribute('aria-selected', String(cam));
    $('#paneGallery').hidden = cam; $('#paneCam').hidden = !cam;
    if (!cam) stopCam();
  }

  /* gallery + cropper */
  const crop = { img: null, zoom: 1, ox: 0, oy: 0, drag: null };
  function cropDraw(cv, k) {
    const c = cv.getContext('2d'), w = cv.width, h = cv.height;
    c.fillStyle = '#e3e9e4'; c.fillRect(0, 0, w, h);
    if (!crop.img) return;
    const s = Math.max(w / crop.img.naturalWidth, h / crop.img.naturalHeight) * crop.zoom;
    const iw = crop.img.naturalWidth * s, ih = crop.img.naturalHeight * s;
    const mx = (iw - w) / 2, my = (ih - h) / 2;
    const ox = Math.max(-mx, Math.min(mx, crop.ox * k)), oy = Math.max(-my, Math.min(my, crop.oy * k));
    c.drawImage(crop.img, (w - iw) / 2 + ox, (h - ih) / 2 + oy, iw, ih);
  }
  function cropPreview() { cropDraw($('#cropCanvas'), 1); }
  function initCropper() {
    const cv = $('#cropCanvas');
    $('#photoFile').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f), i = new Image();
      i.onload = () => { crop.img = i; crop.zoom = 1; crop.ox = crop.oy = 0; $('#cropZoom').value = 1; $('#cropper').hidden = false; $('#cropWarn').hidden = true; cropPreview(); checkFaces(); };
      i.onerror = () => toast('Ce fichier n’est pas une image valide.', 'bad');
      i.src = url; e.target.value = '';
    });
    $('#cropZoom').addEventListener('input', e => { crop.zoom = +e.target.value; cropPreview(); });
    cv.addEventListener('pointerdown', e => { crop.drag = { x: e.clientX, y: e.clientY, ox: crop.ox, oy: crop.oy }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; });
    cv.addEventListener('pointermove', e => {
      if (!crop.drag) return; const k = cv.width / cv.getBoundingClientRect().width;
      crop.ox = crop.drag.ox + (e.clientX - crop.drag.x) * k; crop.oy = crop.drag.oy + (e.clientY - crop.drag.y) * k; cropPreview();
    });
    const end = () => { crop.drag = null; cv.style.cursor = 'grab'; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    $('#cropOk').addEventListener('click', () => {
      if (!crop.img) return;
      const out = document.createElement('canvas'); out.width = 450; out.height = 600; cropDraw(out, 1.5); setPhoto(out, 'Photo enregistrée avec succès.');
      $('#cropper').hidden = true; crop.img = null; toast('Photo enregistrée avec succès', 'good');
    });
  }
  async function checkFaces() {
    const w = $('#cropWarn'); w.hidden = true;
    const t = document.createElement('canvas'); t.width = 300; t.height = 400; cropDraw(t, 1);
    const n = await window.FaceCam.countFaces(t);
    if (n === 0) { w.textContent = 'Aucun visage détecté. Choisissez une photo de face où le visage est bien visible.'; w.hidden = false; }
    else if (n > 1) { w.textContent = 'Plusieurs visages détectés. La photo doit montrer une seule personne.'; w.hidden = false; }
  }

  /* guided camera */
  let cam = null;
  function initCam() {
    const frame = $('#camFrame');
    cam = window.FaceCam.create({
      video: $('#camVideo'),
      onFeedback: f => {
        $('#camMsg').textContent = f.message;
        frame.classList.toggle('good', f.tone === 'good');
        $$('#camChips li').forEach(li => li.classList.toggle('ok', !!(f.checks && f.checks[li.dataset.c])));
        $('#camProg').style.width = Math.round((f.progress || 0) * 100) + '%';
      },
      onCapture: canvas => {
        const fl = $('#camFlash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
        setPhoto(canvas, 'Photo enregistrée avec succès.');
        camUI(false); toast('Photo enregistrée avec succès', 'good');
      },
      onError: m => { $('#camErr').textContent = m; $('#camErr').hidden = false; camUI(false); }
    });
    $('#camStart').addEventListener('click', async () => {
      $('#camErr').hidden = true; camUI(true);
      const ok = await cam.start(); if (!ok) camUI(false);
    });
    $('#camManual').addEventListener('click', () => cam.captureNow());
    $('#camStop').addEventListener('click', stopCam);
  }
  function camUI(on) {
    $('#camFrame').hidden = !on; $('#camChips').hidden = !on; $('#camBar').hidden = !on;
    $('#camStart').hidden = on; $('#camStop').hidden = !on; $('#camManual').hidden = !on;
    if (!on) { $('#camProg').style.width = '0'; $$('#camChips li').forEach(li => li.classList.remove('ok')); }
  }
  function stopCam() { if (cam) cam.stop(); camUI(false); }

  /* ---------- logo ---------- */
  function initLogo() {
    $('#logoFile').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f), i = new Image();
      i.onload = () => {
        const k = Math.min(1, 320 / Math.max(i.naturalWidth, i.naturalHeight));
        const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(i.naturalWidth * k)); cv.height = Math.max(1, Math.round(i.naturalHeight * k));
        cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height);
        state.logo = cv.toDataURL('image/png'); save(); loadImg('logo', state.logo); logoUI();
      };
      i.onerror = () => toast('Ce fichier n’est pas une image valide.', 'bad');
      i.src = url; e.target.value = '';
    });
    $('#logoRemove').addEventListener('click', () => { state.logo = ''; save(); loadImg('logo', ''); logoUI(); });
  }
  function logoUI() {
    const th = $('#logoThumb'); th.innerHTML = '';
    if (state.logo) { const i = new Image(); i.src = state.logo; i.alt = 'Logo'; th.appendChild(i); } else th.innerHTML = '<span>Logo</span>';
    $('#logoRemove').hidden = !state.logo;
  }

  /* ---------- signature ---------- */
  const SW = 900, SH = 300;
  function drawStroke(c, pts, w, h) {
    if (!pts.length) return;
    c.beginPath(); c.moveTo(pts[0][0] * w, pts[0][1] * h);
    if (pts.length === 1) c.lineTo(pts[0][0] * w + 0.1, pts[0][1] * h);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i][0] + pts[i + 1][0]) / 2 * w, my = (pts[i][1] + pts[i + 1][1]) / 2 * h;
      c.quadraticCurveTo(pts[i][0] * w, pts[i][1] * h, mx, my);
    }
    if (pts.length > 1) c.lineTo(pts[pts.length - 1][0] * w, pts[pts.length - 1][1] * h);
    c.stroke();
  }
  function padRedraw() {
    const pad = $('#sigPad'), r = pad.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    pad.width = Math.round(r.width * dpr); pad.height = Math.round(r.height * dpr);
    const c = pad.getContext('2d'); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#0b1f6b'; c.lineWidth = 3 * dpr * (r.width / 450 > 1 ? r.width / 450 : 1);
    state.strokes.forEach(s => drawStroke(c, s, pad.width, pad.height));
  }
  function commitSignature() {
    const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    const c = cv.getContext('2d'); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = '#0b1f6b'; c.lineWidth = 6;
    state.strokes.forEach(s => drawStroke(c, s, SW, SH));
    state.signature = trim(cv); save(); loadImg('signature', state.signature); sigUI();
  }
  function trim(cv) {
    const c = cv.getContext('2d'), d = c.getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (d[(y * cv.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return '';
    const m = 8; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(cv.width - 1, x1 + m); y1 = Math.min(cv.height - 1, y1 + m);
    const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d').drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height); return o.toDataURL('image/png');
  }
  function initSignature() {
    const pad = $('#sigPad'); let cur = null;
    const pt = e => { const r = pad.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    pad.addEventListener('pointerdown', e => { e.preventDefault(); pad.setPointerCapture(e.pointerId); cur = [pt(e)]; state.strokes.push(cur); padRedraw(); });
    pad.addEventListener('pointermove', e => { if (!cur) return; cur.push(pt(e)); padRedraw(); });
    const end = () => { if (!cur) return; cur = null; commitSignature(); };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    $('#sigClear').addEventListener('click', () => { state.strokes = []; state.signature = ''; save(); loadImg('signature', ''); padRedraw(); sigUI(); });
    $('#sigFile').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const url = URL.createObjectURL(f), i = new Image();
      i.onload = () => {
        const k = Math.min(1, 800 / i.naturalWidth), cv = document.createElement('canvas');
        cv.width = Math.round(i.naturalWidth * k); cv.height = Math.round(i.naturalHeight * k);
        const c = cv.getContext('2d'); c.drawImage(i, 0, 0, cv.width, cv.height);
        const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data; // white paper -> transparent
        for (let p = 0; p < d.length; p += 4) { const l = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]; if (l > 200) d[p + 3] = 0; else { d[p] *= 0.4; d[p + 1] *= 0.4; d[p + 2] = Math.min(255, d[p + 2] * 0.4 + 60); d[p + 3] = Math.min(255, (200 - l) * 3); } }
        c.putImageData(im, 0, 0);
        state.strokes = []; padRedraw(); state.signature = trim(cv); save(); loadImg('signature', state.signature); sigUI();
        if (!state.signature) toast('Signature introuvable dans l’image. Utilisez un papier blanc et un stylo foncé.', 'bad');
      };
      i.src = url; e.target.value = '';
    });
    window.addEventListener('resize', padRedraw);
  }
  function sigUI() {
    const m = $('#sigState');
    if (state.signature) { m.textContent = 'Signature enregistrée.'; m.className = 'photo-msg ok'; }
    else { m.textContent = 'Aucune signature pour le moment.'; m.className = 'photo-msg'; }
  }

  /* ---------- step 4: checks + export ---------- */
  function missingList() {
    const m = [], d = state.data;
    if (!state.photo) m.push(['La photo d’identité', 2]);
    if (!d.school.trim()) m.push(['Le nom de l’établissement', 2]);
    fmtOf().fields.forEach(k => { if (FIELDS[k].req && !String(d[k] || '').trim()) m.push([FIELDS[k].label, 2]); });
    if (!state.signature) m.push(['La signature', 3]);
    return m;
  }
  function showMissing() {
    const m = missingList(), box = $('#missing');
    if (!m.length) { box.hidden = true; return true; }
    box.hidden = false; box.innerHTML = '<strong>Il manque encore :</strong>';
    const ul = document.createElement('ul');
    m.forEach(([t, s]) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', () => go(s)); li.appendChild(b); ul.appendChild(li); });
    box.appendChild(ul); return false;
  }
  function cardCanvas(sd) { const cv = document.createElement('canvas'); Kit.render(cv, ctxObj(), sd, { ph: false, scale: 2 }); return cv; }
  const toBlob = (cv, type, q) => new Promise(r => cv.toBlob(r, type, q));
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function baseName() { const d = state.data; return 'carte-scolaire_' + slug(`${d.nom} ${d.prenoms}`) + '_' + (Kit.cardNumber(state) || 'sans-numero'); }
  function markIssued() {
    const iss = store.get(ISSUED_KEY, []); if (!iss.includes(state.serial)) { iss.push(state.serial); store.set(ISSUED_KEY, iss.slice(-2000)); }
  }
  async function pdfBlob() {
    const f = await toBlob(cardCanvas('front'), 'image/jpeg', 0.95), b = await toBlob(cardCanvas('back'), 'image/jpeg', 0.95);
    const dim = fmtOf().orient === 'v' ? [1276, 2024] : [2024, 1276];
    const bytes = async bl => new Uint8Array(await bl.arrayBuffer());
    return Kit.buildPdf({ bytes: await bytes(f), w: dim[0], h: dim[1] }, { bytes: await bytes(b), w: dim[0], h: dim[1] }, fmtOf().orient === 'v', 'Carte d identite scolaire - ' + state.data.school);
  }
  async function exportImage(which) {
    const mime = imgType === 'png' ? 'image/png' : 'image/jpeg', ext = imgType === 'png' ? 'png' : 'jpg';
    let cv;
    if (which === 'both') {
      const a = cardCanvas('front'), b = cardCanvas('back'), g = 60, v = fmtOf().orient === 'v';
      cv = document.createElement('canvas');
      cv.width = v ? a.width * 2 + g * 3 : a.width + g * 2; cv.height = v ? a.height + g * 2 : a.height * 2 + g * 3;
      const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height);
      c.drawImage(a, g, g); c.drawImage(b, v ? a.width + g * 2 : g, v ? g : a.height + g * 2);
    } else cv = cardCanvas(which);
    download(await toBlob(cv, mime, 0.95), `${baseName()}${which === 'both' ? '' : '_' + (which === 'front' ? 'recto' : 'verso')}.${ext}`);
  }
  async function guarded(fn) {
    if (!showMissing()) { toast('Complétez d’abord les éléments manquants.', 'bad'); return; }
    ensureSerial(); save();
    try { await fn(); markIssued(); saveHistory(); toast('Téléchargement lancé', 'good'); }
    catch (e) { if (e && e.name === 'AbortError') return; console.error(e); toast('Échec de la création du fichier. Réessayez.', 'bad'); }
  }

  /* history */
  function saveHistory() {
    const th = document.createElement('canvas'); Kit.render(th, ctxObj(), 'front', { ph: false, scale: 0.3 });
    const h = store.get(HIST_KEY, []).filter(x => x.number !== Kit.cardNumber(state));
    h.unshift({ number: Kit.cardNumber(state), name: `${state.data.prenoms} ${state.data.nom}`.trim(), ts: Date.now(), thumb: th.toDataURL('image/jpeg', 0.7), state });
    while (h.length && !store.set(HIST_KEY, h)) h.pop();
    if (h.length > 8) { h.length = 8; store.set(HIST_KEY, h); }
    renderHistory();
  }
  function renderHistory() {
    const ul = $('#history'); ul.innerHTML = ''; const h = store.get(HIST_KEY, []);
    if (!h.length) { const li = document.createElement('li'); li.className = 'empty'; li.style.border = '0'; li.textContent = 'Vos cartes téléchargées apparaîtront ici.'; ul.appendChild(li); return; }
    h.forEach(x => {
      const li = document.createElement('li'); const im = new Image(); im.src = x.thumb; im.alt = '';
      const meta = document.createElement('div'); meta.className = 'meta';
      const a = document.createElement('strong'); a.textContent = x.name || 'Carte'; const b = document.createElement('span'); b.textContent = `${x.number} · ${new Date(x.ts).toLocaleDateString('fr-FR')}`;
      meta.append(a, b);
      const open = document.createElement('button'); open.type = 'button'; open.className = 'btn small ghost'; open.textContent = 'Rouvrir';
      open.addEventListener('click', () => { state = Object.assign(blank(), x.state); applyState(); go(4); toast('Carte rouverte'); });
      const del = document.createElement('button'); del.type = 'button'; del.className = 'btn small ghost'; del.textContent = 'Supprimer'; del.setAttribute('aria-label', 'Supprimer la carte de ' + (x.name || ''));
      del.addEventListener('click', () => { store.set(HIST_KEY, store.get(HIST_KEY, []).filter(y => y.number !== x.number)); renderHistory(); });
      li.append(im, meta, open, del); ul.appendChild(li);
    });
  }

  /* ---------- navigation ---------- */
  function go(n) {
    step = Math.max(1, Math.min(4, n)); stopCam();
    $$('.step').forEach(s => { s.hidden = +s.dataset.step !== step; });
    $$('#steps button').forEach(b => {
      const i = +b.dataset.go; if (i === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('done', i < step);
    });
    $('#prev').style.visibility = step === 1 ? 'hidden' : 'visible'; $('#next').style.visibility = step === 4 ? 'hidden' : 'visible';
    if (step === 3) requestAnimationFrame(padRedraw);
    if (step === 4) { showMissing(); renderHistory(); }
    if (step === 4) { side = 'front'; syncSide(); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function syncSide() { $$('[data-side]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.side === side))); render(); }

  function applyState() {
    buildFormats(); buildForm(); photoUI(); logoUI(); sigUI();
    loadImg('photo', state.photo); loadImg('logo', state.logo); loadImg('signature', state.signature);
    padRedraw(); render();
  }

  /* ---------- PWA: install + offline ---------- */
  function initPwa() {
    let dip = null;
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); dip = e; $('#btnInstall').hidden = false; });
    $('#btnInstall').addEventListener('click', async () => { if (!dip) return; dip.prompt(); await dip.userChoice; dip = null; $('#btnInstall').hidden = true; });
    window.addEventListener('appinstalled', () => { $('#btnInstall').hidden = true; toast('Application installée', 'good'); });
    const net = () => { const n = $('#net'); n.textContent = navigator.onLine ? 'En ligne' : 'Hors ligne'; n.classList.toggle('off', !navigator.onLine); };
    window.addEventListener('online', net); window.addEventListener('offline', net); net();
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.navigator.standalone && !matchMedia('(display-mode: standalone)').matches;
    $('#iosHint').hidden = !ios;
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e));
  }

  /* ---------- boot ---------- */
  function init() {
    const saved = store.get(DRAFT_KEY, null);
    if (saved) state = Object.assign(blank(), saved, { data: Object.assign(blank().data, saved.data || {}) });
    if (!Kit.FORMATS.some(f => f.id === state.format)) state.format = 'classic';

    $('#formSchool').addEventListener('input', onField); $('#formStudent').addEventListener('input', onField);
    $('#formSchool').addEventListener('change', onField); $('#formStudent').addEventListener('change', onField);
    $$('#steps button').forEach(b => b.addEventListener('click', () => go(+b.dataset.go)));
    $('#prev').addEventListener('click', () => go(step - 1)); $('#next').addEventListener('click', () => go(step + 1));
    $('#seePreview').addEventListener('click', () => $('#preview').scrollIntoView({ behavior: 'smooth' }));
    $$('[data-side]').forEach(b => b.addEventListener('click', () => { side = b.dataset.side; syncSide(); }));
    $$('[data-img]').forEach(b => b.addEventListener('click', () => { imgType = b.dataset.img; $$('[data-img]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); }));
    $('#tabGallery').addEventListener('click', () => tab('gallery')); $('#tabCam').addEventListener('click', () => tab('cam'));
    $('#photoRemove').addEventListener('click', () => { state.photo = ''; save(); loadImg('photo', ''); photoUI(); });
    $('#renewNo').addEventListener('click', () => { state.serial = Kit.newSerial(store.get(ISSUED_KEY, [])); save(); render(); toast('Nouveau numéro généré'); });
    $('#dlPdf').addEventListener('click', () => guarded(async () => download(await pdfBlob(), baseName() + '.pdf')));
    $('#dlFront').addEventListener('click', () => guarded(() => exportImage('front')));
    $('#dlBack').addEventListener('click', () => guarded(() => exportImage('back')));
    $('#dlBoth').addEventListener('click', () => guarded(() => exportImage('both')));
    $('#newCard').addEventListener('click', () => {
      const keep = {}; ['school', 'schoolAddress', 'schoolPhone', 'level', 'year'].forEach(k => keep[k] = state.data[k]);
      const fresh = blank(); fresh.format = state.format; fresh.accent = state.accent; fresh.logo = state.logo; Object.assign(fresh.data, keep);
      state = fresh; save(); applyState(); go(2); toast('Nouvelle carte prête');
    });
    const share = $('#share');
    if (navigator.canShare && navigator.share) {
      try { if (navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })) share.hidden = false; } catch (e) { /* ignore */ }
      share.addEventListener('click', () => guarded(async () => {
        const f = new File([await pdfBlob()], baseName() + '.pdf', { type: 'application/pdf' });
        await navigator.share({ files: [f], title: 'Carte d’identité scolaire' });
      }));
    }

    initCropper(); initCam(); initLogo(); initSignature(); initPwa();
    loadEmblem(); applyState(); go(1);
    if (state.data.school && !state.serial) { ensureSerial(); save(); render(); }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
