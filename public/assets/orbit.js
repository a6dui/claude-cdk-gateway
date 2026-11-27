(() => {
  const canvas = document.getElementById('orbit');
  const panel = document.getElementById('signal');
  const context = canvas.getContext('2d');
  if (!context) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const TAU = Math.PI * 2;
  const samples = 145;
  const filamentCount = 76;
  const bands = 8;
  const filamentPaths = Array.from({ length: filamentCount }, (_, index) => {
    const phi = TAU * index / filamentCount;
    return Array.from({ length: samples }, (_, sample) => {
      const theta = TAU * sample / (samples - 1);
      const twist = 2 * theta + phi;
      const radius = 1.34 + .13 * Math.cos(3 * theta + .72);
      const crossSection = .39 + .08 * Math.sin(3 * theta - .8);
      const offset = crossSection * Math.cos(twist);
      return [
        (radius + offset) * Math.cos(theta),
        (radius + offset) * Math.sin(theta),
        .38 * Math.sin(2 * theta + .1) + .32 * Math.sin(twist),
      ];
    });
  });

  const tones = {
    idle: [208, 171, 250],
    busy: [226, 194, 255],
    success: [151, 241, 220],
    error: [251, 150, 199],
  };
  let tone = [...tones.idle];
  let state = 'idle';
  let width = 0;
  let height = 0;
  let frame = 0;
  let startedAt = 0;
  let changedAt = 0;
  let visible = true;
  let pointer = [0, 0];
  let tilt = [0, 0];
  let phase = 0;

  function draw(time, staticFrame) {
    if (!width || !height) return;
    if (!startedAt) startedAt = time;
    const age = time - startedAt;
    const assemble = staticFrame ? 1 : 1 - Math.pow(1 - Math.min(1, age / 1500), 3);
    const targetTone = tones[state];
    const follow = staticFrame ? 1 : .095;
    tone = tone.map((channel, i) => channel + (targetTone[i] - channel) * follow);
    tilt = tilt.map((angle, i) => angle + (pointer[i] - angle) * follow);

    const settle = staticFrame ? 1 : Math.min(1, age / 2200);
    phase = staticFrame ? .16 : phase + (state === 'busy' ? .026 : 0);
    const turn = -.91 + settle * .88 + phase + tilt[0] * .27;
    const pitch = .62 + tilt[1] * .29;
    const roll = -.31;
    const centerX = width * .51;
    const centerY = height * .46;
    const zoom = Math.min(width / 4.95, height / 3.75) * (.86 + .14 * assemble);
    const ct = Math.cos(turn), st = Math.sin(turn);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const cr = Math.cos(roll), sr = Math.sin(roll);

    function project(point) {
      const [x, y, z] = point;
      const xx = x * ct - y * st;
      const yy = x * st + y * ct;
      const rotatedY = yy * cp - z * sp;
      const depth = yy * sp + z * cp;
      const perspective = 4.9 / (4.9 - depth * .54);
      return [
        centerX + (xx * cr - rotatedY * sr) * zoom * perspective,
        centerY + (xx * sr + rotatedY * cr) * zoom * perspective,
        depth,
      ];
    }

    context.clearRect(0, 0, width, height);
    drawGuide(centerX, centerY, zoom);

    const paths = Array.from({ length: bands }, () => new Path2D());
    const threadEnd = Math.round(18 + (samples - 18) * assemble);
    const visibleThreads = Math.ceil(filamentCount * (.35 + .65 * assemble));
    for (let thread = 0; thread < visibleThreads; thread++) {
      const points = filamentPaths[thread];
      let previous = project(points[0]);
      for (let sample = 1; sample < threadEnd; sample++) {
        const next = project(points[sample]);
        const band = Math.max(0, Math.min(bands - 1, Math.floor((next[2] + 1.5) / 3 * bands)));
        const path = paths[band];
        path.moveTo(previous[0], previous[1]);
        path.lineTo(next[0], next[1]);
        previous = next;
      }
    }
    const rgb = tone.map(Math.round).join(',');
    paths.forEach((path, index) => {
      context.lineWidth = .41 + index * .047;
      context.strokeStyle = 'rgba(' + rgb + ',' + ((.08 + index * .047) * (.45 + assemble * .55)) + ')';
      context.stroke(path);
    });

    for (let index = 0; index < 4; index++) {
      const route = filamentPaths[8 + index * 15];
      const position = (21 + index * 29 + Math.round(phase * 68)) % (threadEnd - 1);
      const [x, y, depth] = project(route[position]);
      if (depth < -.35) continue;
      context.beginPath();
      context.fillStyle = 'rgba(' + rgb + ',.18)';
      context.arc(x, y, 5, 0, TAU);
      context.fill();
      context.beginPath();
      context.fillStyle = '#f1e5ff';
      context.arc(x, y, 1.55, 0, TAU);
      context.fill();
    }
  }

  function drawGuide(x, y, zoom) {
    context.save();
    context.strokeStyle = '#ceb1f52b';
    context.lineWidth = .65;
    context.setLineDash([2, 5]);
    context.beginPath();
    context.ellipse(x, y + 3, zoom * 2.29, zoom * 1.03, -.28, 0, TAU);
    context.stroke();
    context.setLineDash([]);
    context.strokeStyle = '#e2c8ff65';
    for (const angle of [-2.64, -.43, .81, 2.48]) {
      const gx = x + Math.cos(angle) * zoom * 2.18;
      const gy = y + Math.sin(angle) * zoom * 1.1;
      context.beginPath();
      context.moveTo(gx - 4, gy);
      context.lineTo(gx + 4, gy);
      context.moveTo(gx, gy - 4);
      context.lineTo(gx, gy + 4);
      context.stroke();
    }
    context.restore();
  }

  function tick(time) {
    frame = 0;
    if (!visible || document.hidden) return;
    const stillMoving = pointer.some((value, i) => Math.abs(value - tilt[i]) > .003);
    draw(time, reducedMotion.matches);
    if (!reducedMotion.matches && (time - startedAt < 2250 || time - changedAt < 440 || state === 'busy' || stillMoving)) {
      frame = requestAnimationFrame(tick);
    }
  }

  function schedule() {
    if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }

  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    schedule();
  }).observe(panel);

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(panel);

  panel.addEventListener('pointermove', event => {
    if (reducedMotion.matches || event.pointerType === 'touch') return;
    const rect = panel.getBoundingClientRect();
    pointer = [(event.clientX - rect.left) / rect.width - .5, (event.clientY - rect.top) / rect.height - .5];
    schedule();
  });

  panel.addEventListener('pointerleave', () => {
    pointer = [0, 0];
    schedule();
  });

  new MutationObserver(() => {
    state = panel.dataset.state;
    changedAt = performance.now();
    schedule();
  }).observe(panel, { attributes: true, attributeFilter: ['data-state'] });

  reducedMotion.addEventListener('change', () => {
    pointer = [0, 0];
    schedule();
  });

  document.addEventListener('visibilitychange', schedule);
})();
