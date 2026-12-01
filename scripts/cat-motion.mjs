/**
 * Local cutout animation for reviewed cat key art. This never paints a new cat,
 * changes its markings, or manufactures a missing direction. Real run/blink
 * drawings should bypass this pass. All values are sampled offline by the atlas
 * compiler; the game only decodes the resulting ordinary frames.
 */

const clamp = (value, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, value));
const smooth = (value) => { const t = clamp(value); return t * t * (3 - 2 * t); };
const tau = Math.PI * 2;
const frameCounts = { Idle: 8, Collect: 10, Play: 12, Rob: 8, Hit: 8, Boost: 8, Finish: 12, Victory: 12, Defeat: 10, Entrance: 10, Selected: 8, LookAround: 10, Bump: 6, Tired: 8, Emote: 10 };

/** Smoothly sampled pose timing, including anticipation/impact/recovery. */
function curve(phase, keys) {
  if (phase <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (phase <= keys[i][0]) {
      const [x0, y0] = keys[i - 1], [x1, y1] = keys[i];
      return y0 + (y1 - y0) * smooth((phase - x0) / (x1 - x0));
    }
  }
  return keys.at(-1)[1];
}

/**
 * Returns pixel-space local fields. bounds is the already drawn subject's box,
 * not the full logical canvas. pivot is its fixed foot pivot in logical pixels.
 * phase: 0..1. Use i / count for loops, i / (count - 1) for one-shot actions.
 */
export function actionMotion(action, phase, direction = 'SE', frameSize = 256, geometry = {}) {
  const p = clamp(Number.isFinite(phase) ? phase : 0);
  const bounds = geometry.bounds ?? { left: frameSize * .12, top: frameSize * .12, width: frameSize * .76, height: frameSize * .78 };
  const pivot = geometry.pivot ?? { x: frameSize * .5, y: frameSize * .9 };
  const facing = direction.includes('W') ? -1 : direction.includes('E') ? 1 : 0;
  const back = direction === 'N' || direction === 'NW' || direction === 'NE';
  const headX = .5 + facing * .15;
  const headY = back ? .3 : .32;
  const frontX = .5 + facing * .2;
  const tailX = .5 - (facing || 1) * .32;
  const amplitude = Math.sin(p * tau);
  let headDx = 0, headDy = 0, headTurn = 0, chestDx = 0, chestDy = 0;
  let pawDx = 0, pawDy = 0, pawTurn = 0, tailDx = 0, tailDy = 0, earDy = 0;
  let hasMotion = true;
  // "forward" projects the action towards the facing head, with some vertical
  // component in front/back views so eight views never share an arbitrary lean.
  const forward = facing || .18;
  const forwardY = back ? -.35 : facing ? .22 : .5;

  if (action === 'Idle' || action === 'Tired') {
    const breath = amplitude * (action === 'Tired' ? 1.45 : 1);
    chestDy = -.008 * breath;
    headDy = -.005 * breath;
    tailDx = .017 * Math.sin(p * tau);
    earDy = -.004 * Math.sin(p * tau * 2) * Math.sin(p * Math.PI) ** 2;
  } else if (action === 'Collect') {
    const nose = curve(p, [[0, 0], [.15, -.18], [.4, .65], [.55, 1], [.72, .6], [1, 0]]);
    const sniff = Math.sin(p * tau * 3) * Math.sin(p * Math.PI) ** 2;
    headDx = forward * (.018 * nose + .003 * sniff);
    headDy = .046 * nose + .003 * sniff;
    headTurn = forward * .035 * nose;
    chestDx = forward * .014 * nose;
    chestDy = .008 * nose;
    pawDx = forward * .024 * nose;
    pawDy = -.006 * nose;
    tailDx = -.016 * amplitude;
  } else if (action === 'Rob' || action === 'Selected' || action === 'Emote') {
    const strike = curve(p, [[0, 0], [.2, -.28], [.43, 1], [.56, .87], [.78, .2], [1, 0]]);
    const friendly = action === 'Rob' ? 1 : .72;
    chestDx = forward * .025 * strike * friendly;
    headDx = forward * .027 * strike * friendly;
    headDy = -.013 * strike;
    headTurn = forward * .04 * strike;
    pawDx = forward * .07 * strike * friendly;
    pawDy = -.049 * strike * friendly;
    pawTurn = forward * -.13 * strike;
    tailDx = -.022 * amplitude;
    earDy = -.007 * Math.max(0, strike);
  } else if (action === 'Hit' || action === 'Bump') {
    const recoil = curve(p, [[0, 0], [.16, 1], [.35, .75], [.55, -.13], [.75, .08], [1, 0]]);
    const power = action === 'Hit' ? 1 : .65;
    headDx = -forward * .038 * recoil * power;
    headDy = -.022 * recoil * power;
    headTurn = -forward * .055 * recoil;
    chestDx = -forward * .018 * recoil * power;
    chestDy = .012 * recoil;
    pawDx = -forward * .015 * recoil;
    tailDx = .019 * recoil;
    earDy = .01 * recoil;
  } else if (action === 'Boost' || action === 'Entrance') {
    const launch = curve(p, [[0, 0], [.24, -.45], [.49, 1], [.68, .65], [.86, -.08], [1, 0]]);
    headDx = forward * .026 * launch;
    headDy = -.025 * launch;
    chestDx = forward * .022 * launch;
    chestDy = -.018 * launch;
    pawDx = forward * .042 * launch;
    pawDy = -.027 * Math.max(0, launch);
    tailDx = -.03 * launch;
    tailDy = -.018 * launch;
  } else if (action === 'Play') {
    // Two alternating reaches, linked by a quiet anticipation at each end.
    const reach = Math.sin(p * tau) * Math.sin(p * Math.PI) ** 2;
    headDx = forward * .025 * reach;
    headDy = .023 * Math.sin(p * tau * 2);
    headTurn = .06 * reach;
    chestDx = forward * .018 * reach;
    pawDx = forward * .055 * reach;
    pawDy = -.032 * Math.sin(p * tau) ** 2;
    pawTurn = -.1 * reach;
    tailDx = .033 * amplitude;
    tailDy = .012 * Math.sin(p * tau * 2);
  } else if (action === 'Victory' || action === 'Finish') {
    const cheer = action === 'Victory'
      ? Math.sin(p * tau) * .7 + Math.sin(p * tau * 2) * .2
      : curve(p, [[0, 0], [.16, -.2], [.39, 1], [.56, .65], [.74, .9], [1, 0]]);
    chestDy = -.026 * cheer;
    headDy = -.034 * cheer;
    headTurn = forward * .025 * cheer;
    pawDy = -.058 * cheer;
    pawDx = forward * .018 * cheer;
    pawTurn = forward * -.1 * cheer;
    tailDx = .038 * amplitude;
    tailDy = -.016 * cheer;
    earDy = -.006 * cheer;
  } else if (action === 'Defeat') {
    const sigh = curve(p, [[0, 0], [.22, -.13], [.52, 1], [.74, .65], [1, .18]]);
    headDy = .036 * sigh;
    headTurn = forward * -.037 * sigh;
    chestDy = .015 * sigh;
    tailDy = .034 * sigh;
    tailDx = -.012 * amplitude;
    earDy = .011 * sigh;
  } else if (action === 'LookAround') {
    const glance = curve(p, [[0, 0], [.2, -.8], [.38, -.8], [.64, .8], [.8, .8], [1, 0]]);
    headDx = .024 * glance;
    headTurn = .045 * glance;
    earDy = -.004 * Math.sin(p * tau * 2);
    tailDx = .017 * amplitude;
  } else {
    hasMotion = false;
  }

  const fields = [];
  const field = (name, cx, cy, rx, ry, dx, dy, rotation = 0) => fields.push({
    name, x: bounds.left + bounds.width * cx, y: bounds.top + bounds.height * cy,
    rx: bounds.width * rx, ry: bounds.height * ry,
    dx: bounds.width * dx, dy: bounds.height * dy, rotation,
    cos: Math.cos(rotation), sin: Math.sin(rotation),
  });
  if (hasMotion) {
    field('chest', .5 + facing * .06, .59, .35, .27, chestDx, chestDy);
    field('head', headX, headY, .29, .27, headDx, headDy, headTurn);
    field('front-paw', frontX, .79, .18, .2, pawDx, pawDy + pawDx * forwardY * .12, pawTurn);
    field('tail-tip', tailX, .36, .17, .29, tailDx, tailDy);
    field('ear', headX + facing * .13, .11, .105, .12, 0, earDy);
  }
  return {
    schemaVersion: 1, method: 'local-cutout-mesh-warp', action, phase: p, direction,
    frameSize, frameCount: frameCounts[action] ?? 8, bounds, pivot, fields,
    groundFadeStart: Math.min(pivot.y - frameSize * .04, bounds.top + bounds.height * .88),
    edgePadding: Math.max(2, frameSize * .035), maxDisplacement: frameSize * .07,
  };
}

/** The field is continuous and exactly zero at/below the foot pivot. */
export function sampleCatDisplacement(motion, x, y) {
  const { frameSize: size, pivot, edgePadding, fields } = motion;
  if (!fields.length || y >= pivot.y || x <= 0 || y <= 0 || x >= size - 1 || y >= size - 1) return { x: 0, y: 0 };
  let dx = 0, dy = 0;
  for (const field of fields) {
    const px = x - field.x, py = y - field.y;
    const radius = px * px / (field.rx * field.rx) + py * py / (field.ry * field.ry);
    if (radius > 5) continue;
    const weight = Math.exp(-radius * 2.1);
    dx += (field.dx + (field.cos - 1) * px - field.sin * py) * weight;
    dy += (field.dy + field.sin * px + (field.cos - 1) * py) * weight;
  }
  const contact = 1 - smooth((y - motion.groundFadeStart) / Math.max(1, pivot.y - motion.groundFadeStart));
  const edge = smooth(x / edgePadding) * smooth(y / edgePadding) * smooth((size - 1 - x) / edgePadding) * smooth((size - 1 - y) / edgePadding);
  return { x: clamp(dx * contact * edge, -motion.maxDisplacement, motion.maxDisplacement), y: clamp(dy * contact * edge, -motion.maxDisplacement, motion.maxDisplacement) };
}

/**
 * Inverse mesh sampling preserves transparent edges without triangle seams.
 * Bilinear colors are sampled premultiplied by alpha before conversion back to
 * canvas straight alpha; transparent background RGB cannot create dark fringes.
 */
export function deformCatCanvas(sourceCanvas, createCanvas, motion) {
  if (!motion?.fields?.length) return sourceCanvas;
  const size = sourceCanvas.width;
  if (size !== sourceCanvas.height || size !== motion.frameSize) throw new Error('Cat motion expects the same square logical canvas as its descriptor');
  const source = sourceCanvas.getContext('2d').getImageData(0, 0, size, size);
  const output = createCanvas(size, size), context = output.getContext('2d');
  const result = context.createImageData(size, size);
  const pixels = source.data, target = result.data;
  target.set(pixels);
  const cells = 24, pitch = size / cells;
  const grid = Array.from({ length: (cells + 1) ** 2 }, (_, i) => sampleCatDisplacement(motion, Math.min(size - 1, i % (cells + 1) * pitch), Math.min(size - 1, Math.floor(i / (cells + 1)) * pitch)));
  for (let gy = 0; gy < cells; gy++) for (let gx = 0; gx < cells; gx++) {
    const tl = grid[gy * (cells + 1) + gx], tr = grid[gy * (cells + 1) + gx + 1];
    const bl = grid[(gy + 1) * (cells + 1) + gx], br = grid[(gy + 1) * (cells + 1) + gx + 1];
    if (Math.max(...[tl, tr, bl, br].flatMap(point => [Math.abs(point.x), Math.abs(point.y)])) < .001) continue;
    const x0 = Math.floor(gx * pitch), x1 = Math.floor((gx + 1) * pitch);
    const y0 = Math.floor(gy * pitch), y1 = Math.floor((gy + 1) * pitch);
    for (let y = y0; y < y1; y++) {
      if (y >= motion.pivot.y) continue;
      const fy = (y - gy * pitch) / pitch;
      const leftX = tl.x + (bl.x - tl.x) * fy, rightX = tr.x + (br.x - tr.x) * fy;
      const leftY = tl.y + (bl.y - tl.y) * fy, rightY = tr.y + (br.y - tr.y) * fy;
      for (let x = x0; x < x1; x++) {
        const fx = (x - gx * pitch) / pitch;
        const sx = clamp(x - leftX - (rightX - leftX) * fx, 0, size - 1);
        const sy = clamp(y - leftY - (rightY - leftY) * fx, 0, size - 1);
        const ix = Math.floor(sx), iy = Math.floor(sy), ax = sx - ix, ay = sy - iy;
        const a = (iy * size + ix) * 4, b = (iy * size + Math.min(size - 1, ix + 1)) * 4;
        const c = (Math.min(size - 1, iy + 1) * size + ix) * 4, d = (Math.min(size - 1, iy + 1) * size + Math.min(size - 1, ix + 1)) * 4;
        const wa = (1 - ax) * (1 - ay) * pixels[a + 3], wb = ax * (1 - ay) * pixels[b + 3];
        const wc = (1 - ax) * ay * pixels[c + 3], wd = ax * ay * pixels[d + 3];
        const alpha = wa + wb + wc + wd, dest = (y * size + x) * 4;
        target[dest + 3] = Math.round(alpha);
        if (alpha > .01) for (let channel = 0; channel < 3; channel++) target[dest + channel] = Math.round((pixels[a + channel] * wa + pixels[b + channel] * wb + pixels[c + channel] * wc + pixels[d + channel] * wd) / alpha);
        else { target[dest] = 0; target[dest + 1] = 0; target[dest + 2] = 0; }
      }
    }
  }
  context.putImageData(result, 0, 0);
  return output;
}
