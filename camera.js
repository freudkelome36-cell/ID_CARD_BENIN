/* FaceCam — guided ID photo capture.
   Face detection: MediaPipe Face Detector (loaded once from a CDN, then cached by the service worker),
   falling back to the browser's native FaceDetector when available. If neither works, the student can still
   capture manually. Nothing is uploaded: all the processing happens on the device. */
(function () {
  'use strict';

  const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
  const OUT_W = 450, OUT_H = 600;        // 3:4 portrait output
  const HOLD_MS = 1400;                  // how long the pose must stay good before the shot

  let det = null, kind = null, loading = null;

  async function loadDetector() {
    if (kind) return kind;
    if (loading) return loading;
    loading = (async () => {
      try {
        const vision = await import(MP_BASE + '/vision_bundle.mjs');
        const fileset = await vision.FilesetResolver.forVisionTasks(MP_BASE + '/wasm');
        det = await vision.FaceDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MODEL }, runningMode: 'VIDEO', minDetectionConfidence: 0.6
        });
        kind = 'mediapipe'; return kind;
      } catch (e) { console.warn('MediaPipe unavailable:', e); }
      if ('FaceDetector' in window) {
        try { det = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }); kind = 'native'; return kind; }
        catch (e) { console.warn('Native FaceDetector unavailable:', e); }
      }
      return null;
    })();
    const r = await loading; loading = null; return r;
  }

  async function detectVideo(video) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (kind === 'mediapipe') {
      const r = det.detectForVideo(video, performance.now());
      return (r.detections || []).map(d => {
        const b = d.boundingBox, k = d.keypoints || [];
        const P = i => (k[i] ? { x: k[i].x * vw, y: k[i].y * vh } : null);
        let eyes = null;
        if (k.length >= 2) { const a = P(0), b2 = P(1); eyes = a.x < b2.x ? [a, b2] : [b2, a]; }
        return { x: b.originX, y: b.originY, w: b.width, h: b.height, eyes, nose: P(2) };
      });
    }
    if (kind === 'native') {
      const r = await det.detect(video);
      return r.map(f => {
        const b = f.boundingBox; let eyes = null, nose = null;
        (f.landmarks || []).forEach(l => {
          const p = l.locations && l.locations[0]; if (!p) return;
          if (l.type === 'eye') (eyes = eyes || []).push({ x: p.x, y: p.y });
          if (l.type === 'nose') nose = { x: p.x, y: p.y };
        });
        if (eyes && eyes.length === 2) eyes.sort((a, b2) => a.x - b2.x); else eyes = null;
        return { x: b.x, y: b.y, w: b.width, h: b.height, eyes, nose };
      });
    }
    return null;
  }

  /* Used for photos picked from the gallery: returns the number of faces, or null if we cannot tell. */
  async function countFaces(canvas) {
    try {
      const k = await Promise.race([loadDetector(), new Promise(r => setTimeout(() => r(null), 12000))]);
      if (!k) return null;
      if (k === 'mediapipe') {
        await det.setOptions({ runningMode: 'IMAGE' });
        const r = det.detect(canvas);
        await det.setOptions({ runningMode: 'VIDEO' });
        return (r.detections || []).length;
      }
      return (await det.detect(canvas)).length;
    } catch (e) { console.warn(e); return null; }
  }

  const probe = document.createElement('canvas'); probe.width = probe.height = 32;
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  function brightness(video, f) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const x = Math.max(0, f.x), y = Math.max(0, f.y);
    const w = Math.max(4, Math.min(f.w, vw - x)), h = Math.max(4, Math.min(f.h, vh - y));
    pctx.drawImage(video, x, y, w, h, 0, 0, 32, 32);
    const d = pctx.getImageData(0, 0, 32, 32).data; let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4);
  }

  function analyse(faces, video) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const checks = { face: false, center: false, size: false, straight: false, light: false };
    if (!faces || faces.length === 0) return { checks, message: 'Placez votre visage dans l’ovale.', face: null };
    if (faces.length > 1) return { checks, message: 'Une seule personne dans le cadre, s’il vous plaît.', face: null };
    const f = faces[0]; checks.face = true;
    const cx = (f.x + f.w / 2) / vw, cy = (f.y + f.h / 2) / vh;
    checks.center = Math.abs(cx - 0.5) < 0.09 && Math.abs(cy - 0.5) < 0.10;
    const ratio = f.h / vh;
    const tooFar = ratio < 0.32, tooClose = ratio > 0.58;
    checks.size = !tooFar && !tooClose;
    checks.straight = true;
    let tilt = false, turned = false;
    if (f.eyes) {
      const [a, b] = f.eyes, dx = b.x - a.x, dy = b.y - a.y;
      const ang = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);
      tilt = ang > 8;
      if (f.nose && dx > 10) { const mid = (a.x + b.x) / 2; turned = Math.abs(f.nose.x - mid) / dx > 0.22; }
    }
    checks.straight = !tilt && !turned;
    const lum = brightness(video, f);
    checks.light = lum > 65 && lum < 215;

    let message = 'Parfait ! Ne bougez plus…';
    if (tooFar) message = 'Rapprochez-vous un peu.';
    else if (tooClose) message = 'Éloignez-vous un peu.';
    else if (!checks.center) message = 'Centrez votre visage dans l’ovale.';
    else if (tilt) message = 'Redressez la tête, sans l’incliner.';
    else if (turned) message = 'Regardez droit vers la caméra.';
    else if (lum <= 65) message = 'Trop sombre : faites face à une source de lumière.';
    else if (lum >= 215) message = 'Trop de lumière : évitez la lumière directe ou le contre-jour.';
    return { checks, message, face: f, ok: Object.values(checks).every(Boolean) };
  }

  function snapshot(video, face) {
    const vw = video.videoWidth, vh = video.videoHeight;
    const full = document.createElement('canvas'); full.width = vw; full.height = vh;
    full.getContext('2d').drawImage(video, 0, 0, vw, vh);
    let ch, cx, cy;
    if (face) { ch = face.h * 2.35; cx = face.x + face.w / 2; cy = face.y + face.h * 0.62; }
    else { ch = vh * 0.95; cx = vw / 2; cy = vh / 2; }
    let cw = ch * 0.75;
    if (ch > vh) { ch = vh; cw = ch * 0.75; }
    if (cw > vw) { cw = vw; ch = cw / 0.75; }
    const sx = Math.min(Math.max(0, cx - cw / 2), vw - cw), sy = Math.min(Math.max(0, cy - ch / 2), vh - ch);
    const out = document.createElement('canvas'); out.width = OUT_W; out.height = OUT_H;
    const c = out.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(full, sx, sy, cw, ch, 0, 0, OUT_W, OUT_H);
    return out;
  }

  /* opts: { video, onFeedback({message, tone, checks, progress, auto}), onCapture(canvas), onError(text) } */
  function create(opts) {
    const video = opts.video;
    let stream = null, running = false, timer = 0, holdStart = 0, prev = null, lastFace = null;

    async function start() {
      stop();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        opts.onError('La caméra n’est pas disponible ici. Ouvrez le site en HTTPS, ou choisissez une photo dans la galerie.'); return false;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      } catch (e) {
        const m = e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorisez-la dans les réglages du navigateur, puis réessayez.'
          : e && e.name === 'NotFoundError' ? 'Aucune caméra détectée sur cet appareil.'
          : 'Impossible d’ouvrir la caméra (' + ((e && e.name) || 'erreur') + ').';
        opts.onError(m); return false;
      }
      video.srcObject = stream; video.setAttribute('playsinline', ''); video.muted = true;
      await video.play().catch(() => {});
      running = true;
      opts.onFeedback({ message: 'Chargement de la détection du visage…', tone: 'info', checks: {}, progress: 0, auto: false });
      const k = await loadDetector();
      if (!running) return true;
      if (!k) {
        opts.onFeedback({ message: 'Détection automatique indisponible (connexion requise la première fois). Placez-vous face à la caméra puis appuyez sur « Capturer ».', tone: 'warn', checks: {}, progress: 0, auto: false });
        return true;
      }
      loop();
      return true;
    }

    async function loop() {
      if (!running) return;
      try {
        if (video.readyState >= 2 && video.videoWidth) {
          const faces = await detectVideo(video);
          if (!running) return;
          const r = analyse(faces, video);
          lastFace = r.face;
          let progress = 0;
          if (r.ok) {
            const cx = r.face.x + r.face.w / 2, cy = r.face.y + r.face.h / 2;
            const moved = prev && (Math.abs(cx - prev.cx) / video.videoWidth > 0.03 || Math.abs(cy - prev.cy) / video.videoHeight > 0.03);
            prev = { cx, cy };
            if (!holdStart || moved) holdStart = performance.now();
            progress = Math.min(1, (performance.now() - holdStart) / HOLD_MS);
            if (progress >= 1) { capture(r.face); return; }
          } else { holdStart = 0; prev = null; }
          opts.onFeedback({ message: r.message, tone: r.ok ? 'good' : 'info', checks: r.checks, progress, auto: true });
        }
      } catch (e) { console.warn('Detection error', e); }
      timer = setTimeout(loop, 90);
    }

    function capture(face) {
      if (!video.videoWidth) return;
      const out = snapshot(video, face === undefined ? lastFace : face);
      stop();
      opts.onCapture(out);
    }

    function stop() {
      running = false; clearTimeout(timer); holdStart = 0; prev = null;
      if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
      if (video) video.srcObject = null;
    }

    return { start, stop, captureNow: () => capture(), get active() { return running; } };
  }

  window.FaceCam = { create, countFaces, loadDetector };
})();
