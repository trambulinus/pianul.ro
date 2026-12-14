// Port of MorphingShape.path and the press/pull dynamics in SquishySunButtonStyle.
const MusicalShape = (() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const vertices = Array.from({ length: 70 }, (_, i) => {
    const angle = 2 * Math.PI * i / 70;
    return {
      x: Math.cos(angle), y: Math.sin(angle),
      rest: 0.5 + 0.3 * Math.cos(7 * angle) + 0.09 * Math.sin(21 * angle),
      audio: 0.5 * Math.sin(7 * angle)
    };
  });

  function recordedLevel(samples, seconds) {
    const frame = Math.max(0, seconds) * 10;
    const i = Math.floor(frame);
    const previous = samples[i - 1] || 0;
    return previous + ((samples[i] || 0) - previous) * (frame - i);
  }

  function attach(control, readLevel, continuous) {
    const svg = control.querySelector("svg");
    const path = svg.querySelector("path");
    let anchorX = 0, anchorY = 0, pullX = 0, pullY = 0, press = 0;
    let vx = 0, vy = 0, vp = 0, targetX = 0, targetY = 0;
    let finger = null, dragged = false, skipClick = false;
    let visible = false, frame = 0, last = 0, lastLevel = -1;

    function draw(level) {
      const points = vertices.map(vertex => {
        const radius = 1.08 * (vertex.rest + vertex.audio * level);
        const x = radius * vertex.x, y = radius * vertex.y;
        const distanceSquared = (x - anchorX) ** 2 + (y - anchorY) ** 2;
        const grip = (1 + 2.6 * distanceSquared) ** -2;
        const carry = 0.12 + 0.88 * grip;
        const compress = 1 - press * (0.035 + 0.14 * grip);
        return (x * compress + pullX * carry).toFixed(4) + ',' + (y * compress + pullY * carry).toFixed(4);
      });
      path.setAttribute("d", "M" + points.join("L") + "Z");
      lastLevel = level;
    }

    function request() {
      if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function tick(now) {
      frame = 0;
      const elapsed = last ? Math.min((now - last) / 1000, 0.05) : 0;
      last = now;
      const steps = Math.max(1, Math.ceil(elapsed * 120));
      const dt = elapsed / steps;
      const stiffness = finger ? 410 : 270;
      const damping = reduced.matches ? 40 : finger ? 30 : 14;
      const pressTarget = finger && !dragged ? (reduced.matches ? 0.35 : 1) : 0;
      const wasDeformed = pullX || pullY || press;
      for (let i = 0; i < steps; i++) {
        vx += (stiffness * (targetX - pullX) - damping * vx) * dt;
        vy += (stiffness * (targetY - pullY) - damping * vy) * dt;
        vp += (420 * (pressTarget - press) - 25 * vp) * dt;
        pullX += vx * dt;
        pullY += vy * dt;
        press += vp * dt;
      }
      const moving = finger || Math.hypot(pullX, pullY) >= 0.001 || Math.hypot(vx, vy) >= 0.015 ||
        Math.abs(press) >= 0.004 || Math.abs(vp) >= 0.04;
      if (!moving) pullX = pullY = vx = vy = press = vp = 0;
      const level = reduced.matches ? 0 : readLevel(now);
      if (moving || wasDeformed || level !== lastLevel) draw(level);
      if (moving || (!reduced.matches && continuous())) request();
      else last = 0;
    }
    function move(e) {
      if (!finger || e.pointerId !== finger.id) return;
      const dx = (e.clientX - finger.x) / finger.radius;
      const dy = (e.clientY - finger.y) / finger.radius;
      const distance = Math.hypot(dx, dy);
      if (distance * finger.radius < 5 && !dragged) return;
      dragged = true;
      const limit = reduced.matches ? 0.13 : 0.46;
      const scale = distance ? limit * Math.tanh(distance / limit) / distance : 0;
      targetX = finger.startX + dx * scale;
      targetY = finger.startY + dy * scale;
      const cap = Math.max(1, Math.hypot(targetX, targetY) / limit);
      targetX /= cap;
      targetY /= cap;
      const elapsed = Math.max(8, e.timeStamp - finger.time);
      finger.speedX = 1000 * (e.clientX - finger.lastX) / (elapsed * finger.radius);
      finger.speedY = 1000 * (e.clientY - finger.lastY) / (elapsed * finger.radius);
      Object.assign(finger, {lastX: e.clientX, lastY: e.clientY, time: e.timeStamp});
    }
    control.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0 || finger) return;
      const box = svg.getBoundingClientRect();
      const radius = box.width / 2;
      if (!radius) return;
      anchorX = (e.clientX - box.left) / radius - 1;
      anchorY = (e.clientY - box.top) / radius - 1;
      dragged = skipClick = false;
      finger = {id:e.pointerId, x:e.clientX, y:e.clientY, lastX:e.clientX, lastY:e.clientY,
        startX:pullX, startY:pullY, radius, time:e.timeStamp, speedX:0, speedY:0};
      targetX = pullX;
      targetY = pullY;
      control.setPointerCapture(e.pointerId);
      request();
    });
    function release(e) {
      if (!finger || (e.pointerId != null && e.pointerId !== finger.id)) return;
      if (e.type === "pointerup" && (e.clientX !== finger.lastX || e.clientY !== finger.lastY)) move(e);
      if (dragged && e.type === "pointerup" && !reduced.matches && e.timeStamp - finger.time < 80) {
        vx += finger.speedX * 0.18;
        vy += finger.speedY * 0.18;
        const cap = Math.max(1, Math.hypot(vx, vy) / 4);
        vx /= cap;
        vy /= cap;
      }
      skipClick = dragged || e.type !== "pointerup";
      finger = null;
      targetX = targetY = 0;
      request();
    }
    control.addEventListener("pointermove", move);
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) control.addEventListener(event, release);
    window.addEventListener("blur", release);
    control.addEventListener("dragstart", e => e.preventDefault());
    control.addEventListener("click", e => {
      if (skipClick && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
      skipClick = false;
    }, true);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) request();
      else { cancelAnimationFrame(frame); frame = last = 0; }
    }).observe(control);
    reduced.addEventListener("change", request);
    document.addEventListener("visibilitychange", request);
    draw(0);
    return request;
  }

  function preview(control) {
    const cycle = phraseLevels.phrase.length / 10 + 2.4;
    return attach(control, now => recordedLevel(phraseLevels.phrase, (now / 1000) % cycle), () => true);
  }
  return { attach, preview, recordedLevel };
})();
