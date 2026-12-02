(function () {
'use strict';
/**
 * liquid-glass.js: refracting glass over a WebGL2 background. No dependencies.
 *
 *   import { createLiquidGlass } from './liquid-glass.js';
 *   const glass = createLiquidGlass(areaElement, { image: '/bg.jpg' });
 *   glass.set({ bend: 2 }); glass.refresh(); glass.destroy();
 *
 * Any element inside `areaElement` with the attribute data-glass becomes glass (max 12).
 * Note: only the canvas background is refracted, not DOM content behind the glass.
 */

const MAX = 48;

// The host site may force these with !important; inline !important wins over that.
const IMP = (el, prop, val) => el.style.setProperty(prop, val, 'important');
const RESTORE = (el, prop, val) => (val ? el.style.setProperty(prop, val) : el.style.removeProperty(prop));

const DEFAULTS = {
  rimWidth: 28,
  bend: 1.1,
  dispersion: 0.1,
  zoom: 1.03,
  highlight: 0.55,
  veil: 0.22,          // 0..1: soft tint under the glass so text stays easy to read
  style: 'soft',    // backdrop: 'soft' (glow + faint lines, default), 'contour' (clearer lines) or 'glow' (blobs only)
  image: null,      // URL of a same-origin picture to refract instead
  lightTheme: false, // light palette for the glow (use with light page themes)
  scope: null, // element searched for [data-glass]; default = the area itself
};

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
#define MAX ${MAX}

uniform vec2 uRes;     // area size, CSS px
uniform vec2 uPx;      // canvas size, device px
uniform float uTime, uRim, uBend, uDisp, uZoom, uHigh, uHasTex, uLightTheme, uLines, uVeil;
uniform int uCount;
uniform vec4 uRect[MAX];   // x, y, w, h (CSS px, top-left origin)
uniform float uRad[MAX];
uniform vec2 uLight;
uniform vec2 uImg;
uniform sampler2D uTex;
out vec4 outColor;

float sdRR(vec2 p, vec2 c, vec2 h, float r) {
  vec2 q = abs(p - c) - (h - r);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float blob(vec2 q, vec2 c, float r) {
  vec2 d = (q - c) * vec2(uRes.x / uRes.y, 1.0);
  return exp(-dot(d, d) / (r * r));
}

vec3 glow(vec2 p) {
  vec2 q = p / uRes;
  float t = uTime * 0.15;
  vec3 c = vec3(0.03, 0.04, 0.08);
  c += vec3(0.15, 0.45, 1.00) * blob(q, vec2(0.25 + 0.15 * sin(t * 1.3), 0.35 + 0.20 * cos(t * 0.9)), 0.34);
  c += vec3(1.00, 0.25, 0.60) * blob(q, vec2(0.75 + 0.12 * cos(t * 1.1), 0.30 + 0.18 * sin(t * 1.4)), 0.30);
  c += vec3(0.20, 0.95, 0.65) * blob(q, vec2(0.50 + 0.20 * sin(t * 0.8), 0.80 + 0.10 * cos(t * 1.2)), 0.30);
  c += vec3(1.00, 0.70, 0.20) * blob(q, vec2(0.90 + 0.06 * sin(t * 1.7), 0.85 + 0.10 * cos(t)), 0.22);
  return mix(vec3(0.03, 0.04, 0.08), c, 0.6);   // keep it dim enough for white text
}

vec3 glowLight(vec2 p) {
  vec2 q = p / uRes;
  float t = uTime * 0.15;
  vec3 c = vec3(0.94, 0.96, 1.00);
  c = mix(c, vec3(0.55, 0.75, 1.00), 0.75 * blob(q, vec2(0.25 + 0.15 * sin(t * 1.3), 0.35 + 0.20 * cos(t * 0.9)), 0.34));
  c = mix(c, vec3(1.00, 0.72, 0.86), 0.70 * blob(q, vec2(0.75 + 0.12 * cos(t * 1.1), 0.30 + 0.18 * sin(t * 1.4)), 0.30));
  c = mix(c, vec3(0.65, 0.95, 0.85), 0.70 * blob(q, vec2(0.50 + 0.20 * sin(t * 0.8), 0.80 + 0.10 * cos(t * 1.2)), 0.30));
  c = mix(c, vec3(1.00, 0.88, 0.60), 0.60 * blob(q, vec2(0.90 + 0.06 * sin(t * 1.7), 0.85 + 0.10 * cos(t)), 0.22));
  return c;
}

float field(vec2 q, float t) {
  return 0.25 * (sin(q.x * 3.1 + t * 1.3) + sin(q.y * 2.7 - t) + sin((q.x + q.y) * 2.3 + t * 0.8)
               + sin(length(q - vec2(0.9 + 0.4 * sin(t * 0.5), 0.5)) * 5.0 - t * 1.1));
}
float lineMask(float f, float w) {
  float fr = fract(f);
  return 1.0 - smoothstep(0.0, w, min(fr, 1.0 - fr));
}
vec3 pal(float x) { return 0.5 + 0.5 * cos(6.2831 * (x + vec3(0.0, 0.33, 0.67))); }

// Fine flowing contour lines over the soft glow: edges give the lens something to bend.
vec3 contours(vec2 p, vec3 base) {
  vec2 q = p / uRes;
  q.x *= uRes.x / uRes.y;
  float t = uTime * 0.12;
  float f1 = field(q, t) * 7.0;
  float f2 = field(q * 2.1 + vec2(3.7, 1.3), -t * 0.8) * 12.0;
  float l1 = lineMask(f1, 0.055);
  float l2 = lineMask(f2, 0.07);
  vec3 c1 = pal(f1 * 0.09 + q.x * 0.35);
  vec3 c2 = pal(f2 * 0.05 + 0.3);
  if (uLightTheme > 0.5) {
    vec3 c = mix(base, c1 * 0.7, l1 * 0.45 * uLines);
    return mix(c, c2 * 0.75, l2 * 0.18 * uLines);
  }
  return base + (c1 * l1 * 0.3 + c2 * l2 * 0.1) * uLines;
}

vec3 bg(vec2 p) {
  p = clamp(p, vec2(0.0), uRes);
  if (uHasTex > 0.5) {
    float s = max(uRes.x / uImg.x, uRes.y / uImg.y);
    vec2 sz = uImg * s;
    vec2 uv = (p - (uRes - sz) * 0.5) / sz;
    return texture(uTex, vec2(uv.x, 1.0 - uv.y)).rgb;
  }
  vec3 base = uLightTheme > 0.5 ? glowLight(p) : glow(p);
  return uLines > 0.001 ? contours(p, base) : base;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) * (uRes / uPx);

  float d = 1e5, dS = 1e5, dNear = 1e5, bestArea = 1e9;
  int idx = -1, idxNear = -1;
  for (int i = 0; i < MAX; i++) {
    if (i >= uCount) break;
    vec4 r = uRect[i];
    vec2 h = r.zw * 0.5;
    vec2 c = r.xy + h;
    vec2 dd = abs(p - c);
    if (dd.x > h.x + 40.0 || dd.y > h.y + 40.0) continue;   // too far to matter
    float di = sdRR(p, c, h, uRad[i]);
    float area = h.x * h.y;
    if (di < 0.0 && area < bestArea) { bestArea = area; idx = i; d = di; }   // innermost shape wins
    if (di < dNear) { dNear = di; idxNear = i; }
    dS = min(dS, sdRR(p - vec2(0.0, 10.0), c, h, uRad[i]));
  }
  if (idx < 0) { d = dNear; if (dNear < 1.0) idx = idxNear; }

  // Soft shadow just below each shape (outside only)
  float sh = (1.0 - smoothstep(-6.0, 26.0, dS)) * 0.35;
  float outside = smoothstep(-0.5, 0.5, d);
  vec3 base = bg(p) * mix(1.0, 1.0 - sh, outside);

  if (idx < 0 || d > 1.0) { outColor = vec4(base, 1.0); return; }

  vec4 r = uRect[idx];
  vec2 h = r.zw * 0.5;
  vec2 c = r.xy + h;
  float rad = uRad[idx];

  float rim = min(uRim, min(h.x, h.y) * 0.7);
  float small = 1.0 - smoothstep(30.0, 70.0, min(h.x, h.y) * 2.0);   // buttons, chips: gentler lens
  float bendE = uBend * mix(1.0, 0.6, small);
  float dispE = uDisp * mix(1.0, 0.6, small);
  float highE = uHigh * mix(1.0, 0.65, small);   // small elements get a proportionally smaller rim
  float dIn = max(-d, 0.0);
  float t = clamp(dIn / rim, 0.0, 1.0);
  float m = 1.0 - sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0));

  // Edge direction from a slightly rounder copy of the shape
  float r2 = min(rad + rim * 0.6, min(h.x, h.y));
  vec2 ex = vec2(1.0, 0.0), ey = vec2(0.0, 1.0);
  vec2 g = vec2(
    sdRR(p + ex, c, h, r2) - sdRR(p - ex, c, h, r2),
    sdRR(p + ey, c, h, r2) - sdRR(p - ey, c, h, r2));
  float gl = length(g);
  vec2 n = gl > 1e-4 ? g / gl : vec2(0.0);   // points outward

  vec2 local = p - c;
  vec2 sp = c + local / uZoom;
  vec2 off = -n * m * rim * bendE;

  vec3 col;
  col.r = bg(sp + off * (1.0 - dispE)).r;
  col.g = bg(sp + off).g;
  col.b = bg(sp + off * (1.0 + dispE)).b;

  // Keep white text readable
  if (uLightTheme < 0.5) col -= max(col - 0.8, 0.0) * 0.45;   // only the very brightest spots

  // Soft veil keeps text readable over any backdrop detail
  col = mix(col, uLightTheme > 0.5 ? vec3(0.97, 0.98, 1.0) : vec3(0.035, 0.045, 0.085), uVeil);

  // Luminous rim: the bent zone catches a little extra light, like a thick lens edge
  col = mix(col, col * 1.1 + 0.02, m * 0.3);

  // Specular edge highlights: crisp line + soft inner band, lit side strong, far side faint
  vec2 L = uLight - c;
  float ll = length(L);
  vec2 ld = ll > 1.0 ? L / ll : normalize(vec2(-0.7, -0.7));
  float crisp = 1.0 - smoothstep(0.0, 1.6, dIn);
  float band = exp(-dIn / 7.0);
  float spec = pow(max(dot(n, ld), 0.0), 6.0) + 0.45 * pow(max(dot(n, -ld), 0.0), 6.0);
  col += spec * (crisp + band * 0.22) * highE;
  col += crisp * 0.16 * highE;                       // thin outline all the way round

  float cov = clamp(0.5 - d, 0.0, 1.0);   // 1px anti-aliased edge
  outColor = vec4(mix(base, col, cov), 1.0);
}`;

function resolveRadius(el, w, h) {
  const raw = getComputedStyle(el).borderTopLeftRadius || '0px';
  const tok = raw.split(' ')[0];
  const v = parseFloat(tok) || 0;
  const px = tok.endsWith('%') ? (v / 100) * Math.min(w, h) : v;
  return Math.max(0, Math.min(px, Math.min(w, h) / 2));
}

function createLiquidGlass(area, userOptions = {}) {
  const opts = { ...DEFAULTS, ...userOptions };

  // ---- area setup -------------------------------------------------------
  const prevArea = { position: area.style.position, isolation: area.style.isolation, background: area.style.background };
  if (getComputedStyle(area).position === 'static') area.style.position = 'relative';
  area.style.isolation = 'isolate';

  const reducedMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = reducedMQ.matches;

  // ---- WebGL2 canvas ----------------------------------------------------
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:block;';
  let gl = null;
  try {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  } catch (_) { /* fall through */ }

  let prog = null, U = {}, tex = null, hasTex = false, imgW = 1, imgH = 1;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.error('[liquid-glass] shader error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  function initGL() {
    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('[liquid-glass] link error:', gl.getProgramInfoLog(prog));
      return false;
    }
    gl.useProgram(prog);
    U = {};
    ['uRes', 'uPx', 'uTime', 'uRim', 'uBend', 'uDisp', 'uZoom', 'uHigh', 'uHasTex',
     'uCount', 'uRect', 'uRad', 'uLight', 'uImg', 'uTex', 'uLightTheme', 'uLines', 'uVeil'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
    tex = gl.createTexture();
    hasTex = false;
    return true;
  }

  // ---- fallback ---------------------------------------------------------
  if (!gl || !initGL()) {
    return applyFallback();
  }

  function applyFallback() {
    const style = document.createElement('style');
    style.textContent =
      '[data-liquid-fallback] [data-glass]{background:rgba(255,255,255,.08);' +
      '-webkit-backdrop-filter:blur(18px) saturate(1.6);backdrop-filter:blur(18px) saturate(1.6);' +
      'box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 1px 0 rgba(255,255,255,.3);}';
    document.head.appendChild(style);
    area.setAttribute('data-liquid-fallback', '');
    if (opts.scope) opts.scope.setAttribute('data-liquid-fallback', '');
    const paint = () => {
      area.style.background = opts.image
        ? `center / cover no-repeat url("${opts.image}")`
        : 'radial-gradient(circle at 25% 35%,#2f6bff 0,transparent 45%),' +
          'radial-gradient(circle at 75% 30%,#ff3f9a 0,transparent 42%),' +
          'radial-gradient(circle at 50% 80%,#2ee6a6 0,transparent 42%),#070a14';
    };
    paint();
    return {
      set(o) { Object.assign(opts, o); paint(); },
      refresh() {},
      destroy() {
        style.remove();
        area.removeAttribute('data-liquid-fallback');
        if (opts.scope) opts.scope.removeAttribute('data-liquid-fallback');
        area.style.background = prevArea.background;
        area.style.position = prevArea.position;
        area.style.isolation = prevArea.isolation;
      },
    };
  }

  area.insertBefore(canvas, area.firstChild);

  // ---- image background -------------------------------------------------
  let imgToken = 0;
  function loadImage(url) {
    const token = ++imgToken;
    hasTex = false;
    dirty = true;
    if (!url) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (token !== imgToken || !gl) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      imgW = img.naturalWidth || 1;
      imgH = img.naturalHeight || 1;
      hasTex = true;
      dirty = true;
    };
    img.onerror = () => console.error('[liquid-glass] image failed to load (CORS?):', url);
    img.src = url;
  }

  // ---- state ------------------------------------------------------------
  const rects = new Float32Array(MAX * 4);
  const radii = new Float32Array(MAX);
  const touched = new Map(); // el -> previous inline background
  let cssW = 1, cssH = 1, dpr = 1;
  let light = [0, 0], lightT = [0, 0], pointerSeen = false;
  let dirty = true, lastSig = '';
  let areaVisible = true, tabVisible = !document.hidden;
  let raf = 0, t0 = performance.now(), destroyed = false;

  function resize() {
    const r = area.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    if (!pointerSeen) { lightT = [cssW * 0.3, 0]; if (!light[0] && !light[1]) light = lightT.slice(); }
    dirty = true;
  }

  function restoreEl(prev, el) {
    RESTORE(el, 'background', prev.bg);
    RESTORE(el, 'backdrop-filter', prev.bf);
    RESTORE(el, '-webkit-backdrop-filter', prev.wbf);
  }

  function readShapes() {
    const ar = area.getBoundingClientRect();
    const ox = ar.left + area.clientLeft;
    const oy = ar.top + area.clientTop;
    const els = (opts.scope || area).querySelectorAll('[data-glass]');
    const seen = new Set();
    let n = 0;
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (!touched.has(el)) {
        touched.set(el, { bg: el.style.getPropertyValue('background'), bf: el.style.getPropertyValue('backdrop-filter'), wbf: el.style.getPropertyValue('-webkit-backdrop-filter') });
        const tint = el.getAttribute('data-glass-tint');   // "r,g,b,a": keep a colour tint (coloured buttons)
        IMP(el, 'background', tint ? 'rgba(' + tint + ')' : 'transparent');
        IMP(el, 'backdrop-filter', 'none');          // a CSS blur would smear the refraction
        IMP(el, '-webkit-backdrop-filter', 'none');
      }
      seen.add(el);
      if (n >= MAX) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) continue;
      rects[n * 4] = b.left - ox;
      rects[n * 4 + 1] = b.top - oy;
      rects[n * 4 + 2] = b.width;
      rects[n * 4 + 3] = b.height;
      radii[n] = el.getAttribute('data-glass-radius') === 'pill'
        ? Math.min(b.width, b.height) / 2
        : resolveRadius(el, b.width, b.height);
      n++;
    }
    // elements that lost data-glass get their own styles back
    touched.forEach((prev, el) => { if (!seen.has(el)) { restoreEl(prev, el); touched.delete(el); } });
    return n;
  }

  function draw(now, count) {
    gl.useProgram(prog);
    gl.uniform2f(U.uRes, cssW, cssH);
    gl.uniform2f(U.uPx, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, reduced ? 0 : (now - t0) / 1000);
    gl.uniform1f(U.uRim, Math.max(1, opts.rimWidth));
    gl.uniform1f(U.uBend, opts.bend);
    gl.uniform1f(U.uDisp, opts.dispersion);
    gl.uniform1f(U.uZoom, Math.max(0.1, opts.zoom));
    gl.uniform1f(U.uHigh, opts.highlight);
    gl.uniform1f(U.uHasTex, hasTex ? 1 : 0);
    gl.uniform1f(U.uLightTheme, opts.lightTheme ? 1 : 0);
    gl.uniform1f(U.uLines, opts.style === 'glow' ? 0 : opts.style === 'contour' ? 1 : 0.4);
    gl.uniform1f(U.uVeil, opts.veil);
    gl.uniform2f(U.uImg, imgW, imgH);
    gl.uniform1i(U.uCount, count);
    gl.uniform4fv(U.uRect, rects);
    gl.uniform1fv(U.uRad, radii);
    gl.uniform2f(U.uLight, light[0], light[1]);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(U.uTex, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0;
    if (destroyed || !areaVisible || !tabVisible || (gl.isContextLost && gl.isContextLost())) return;

    light[0] += (lightT[0] - light[0]) * 0.18;
    light[1] += (lightT[1] - light[1]) * 0.18;

    const count = readShapes();
    let sig = count + '|' + cssW + 'x' + cssH + '|' + light[0].toFixed(1) + ',' + light[1].toFixed(1);
    for (let i = 0; i < count * 4; i++) sig += ',' + rects[i].toFixed(1);
    for (let i = 0; i < count; i++) sig += ',' + radii[i].toFixed(1);

    const animated = !opts.image && !reduced;       // glow animates; image only redraws on change
    if (animated || dirty || sig !== lastSig) {
      draw(now, count);
      lastSig = sig;
      dirty = false;
    }
    schedule();
  }

  function schedule() {
    if (!raf && !destroyed && areaVisible && tabVisible) raf = requestAnimationFrame(frame);
  }

  // ---- observers / listeners -------------------------------------------
  const io = new IntersectionObserver((entries) => {
    areaVisible = entries[entries.length - 1].isIntersecting;
    if (areaVisible) { dirty = true; schedule(); }
  });
  io.observe(area);

  const ro = new ResizeObserver(() => { resize(); schedule(); });
  ro.observe(area);

  const onVis = () => { tabVisible = !document.hidden; if (tabVisible) { dirty = true; schedule(); } };
  document.addEventListener('visibilitychange', onVis);

  const onMove = (e) => {
    const r = area.getBoundingClientRect();
    lightT = [e.clientX - r.left, e.clientY - r.top];
    pointerSeen = true;
    schedule();
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const onMQ = () => { reduced = reducedMQ.matches; dirty = true; schedule(); };
  reducedMQ.addEventListener('change', onMQ);

  const onLost = (e) => { e.preventDefault(); if (raf) cancelAnimationFrame(raf); raf = 0; };
  const onRestored = () => {
    if (initGL()) { loadImage(opts.image); resize(); dirty = true; schedule(); }
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  // ---- go ---------------------------------------------------------------
  resize();
  loadImage(opts.image);
  schedule();

  return {
    set(o = {}) {
      const imageChanged = 'image' in o && o.image !== opts.image;
      Object.assign(opts, o);
      if (imageChanged) loadImage(opts.image);
      dirty = true;
      schedule();
    },
    refresh() {
      resize();
      dirty = true;
      lastSig = '';
      schedule();
    },
    destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', onMove);
      reducedMQ.removeEventListener('change', onMQ);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      touched.forEach(restoreEl);
      touched.clear();
      const ext = gl.getExtension('WEBGL_lose_context');
      if (ext) ext.loseContext();
      canvas.remove();
      area.style.position = prevArea.position;
      area.style.isolation = prevArea.isolation;
    },
  };
}


window.createLiquidGlass = createLiquidGlass;


// ---- HeroApp integration -------------------------------------------------
// Site-wide Liquid Glass. A fixed WebGL background sits behind the whole site;
// the visible nav, panels, buttons, chips, inputs, dropdowns and sliders (up to 48 at
// a time) become refracting glass. On the quiz map, which is opaque DOM, the toolbar
// gets CSS glass instead (SVG refraction in Chromium browsers, frosted elsewhere).
// Switch it off with SITE.features.liquidGlass = false; tune it with SITE.glass.
(function bootSiteGlass() {
  if (typeof SITE === 'undefined' || (SITE.features && SITE.features.liquidGlass === false)) return;

  const MAX_SHAPES = 48;
  const CONTAINERS = [
    '#top-nav', '#mobile-tabbar', '.view-section .glass-panel', '.daily-challenge-card',
    '#confirm-modal .cm-card', '#global-msg-modal > .glass-panel', '.nav-more-menu', '.custom-combo-list',
  ].join(',');
  const CONTROLS = [
    'button', '.st-chip', '.cm-btn', 'select', 'textarea', 'input[type=range]',
    'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file])',
  ].join(',');
  const QUIZ_GLASS = '#quiz-view .quiz-toolbar';
  const QUIZ_PARTS = '#quiz-view .quiz-toolbar button, #quiz-view .quiz-toolbar [class*="bg-slate-100"]';

  const root = document.documentElement;
  let area = null, glass = null, lastLight = null, raf = 0, timer = 0, running = false;
  let chromeCache = new WeakMap();

  const chromium = !!(navigator.userAgentData && navigator.userAgentData.brands.some((b) => b.brand === 'Chromium')) ||
                   /Chrome\//.test(navigator.userAgent) && !/Edge\/|OPR\//.test(navigator.userAgent);

  function injectCSS() {
    if (document.getElementById('liquid-glass-css')) return;
    const st = document.createElement('style');
    st.id = 'liquid-glass-css';
    st.textContent =
      'html.lg-on.dark [data-glass] [class*="bg-white"]{background-color:rgba(255,255,255,.07)!important}' +
      'html.lg-on:not(.dark) [data-glass] [class*="bg-white"]{background-color:rgba(255,255,255,.4)!important}' +
      'html.lg-on.dark [data-glass] :is([class*="text-slate-400"],[class*="text-slate-500"]){color:rgba(255,255,255,.8)!important}' +
      'html.lg-on :is(button,.st-chip,.cm-btn,select)[data-glass]:hover{filter:brightness(1.2)}' +
      'html.lg-on :is(button,.st-chip,.cm-btn)[data-glass]:active{filter:brightness(.92)}';
    document.head.appendChild(st);
  }

  // ---------- helpers ----------
  function parseColor(str) {
    let m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(str);
    if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) };
    m = /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\)$/.exec(str);
    if (m) return { r: m[1] * 255, g: m[2] * 255, b: m[3] * 255, a: m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) };
    return null;
  }

  function visible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8) return false;
    if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  // Does this control look like a control (fill or border)? Plain text links do not.
  function chromeOf(el, dark) {
    const hit = chromeCache.get(el);
    if (hit && performance.now() - hit.t < 2000) return hit.v;
    const cs = getComputedStyle(el);
    const bg = parseColor(cs.backgroundColor);
    const bc = parseColor(cs.borderTopColor);
    const hasBg = !bg || bg.a > 0.04;
    const hasBorder = parseFloat(cs.borderTopWidth) > 0 && cs.borderTopStyle !== 'none' && (!bc || bc.a > 0.04);
    let v = null;
    if (hasBg || hasBorder) {
      v = { tint: bg && bg.a > 0.5 ? [Math.round(bg.r), Math.round(bg.g), Math.round(bg.b), dark ? 0.32 : 0.5].join(',') : null };
    }
    chromeCache.set(el, { t: performance.now(), v });
    return v;
  }

  function clearMarks() {
    document.querySelectorAll('[data-glass]').forEach((el) => {
      el.removeAttribute('data-glass'); el.removeAttribute('data-glass-tint'); el.removeAttribute('data-glass-radius');
    });
  }

  // ---------- CSS glass for the quiz map ----------
  const css = { svg: null, n: 0, items: new Map() };

  function ensureSvg() {
    if (css.svg) return css.svg;
    css.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    css.svg.setAttribute('width', '0'); css.svg.setAttribute('height', '0');
    css.svg.style.cssText = 'position:absolute;pointer-events:none';
    css.svg.innerHTML = '<defs></defs>';
    document.body.appendChild(css.svg);
    return css.svg;
  }

  function displacementMap(w, h, r, rim) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(w, h);
    const hx = w / 2, hy = h / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const px = x + 0.5 - hx, py = y + 0.5 - hy;
        const qx = Math.abs(px) - (hx - r), qy = Math.abs(py) - (hy - r);
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
        const d = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
        let nx = 0, ny = 0, m = 0;
        if (d < 0) {
          const t = Math.min(-d / rim, 1);
          m = 1 - Math.sqrt(Math.max(1 - (1 - t) * (1 - t), 0));
          const len = Math.hypot(ox, oy);
          if (len > 1e-4) { nx = Math.sign(px) * ox / len; ny = Math.sign(py) * oy / len; }
          else if (qx > qy) nx = Math.sign(px); else ny = Math.sign(py);
        }
        const k = (y * w + x) * 4;
        img.data[k] = Math.round(255 * (0.5 - nx * m * 0.5));       // sample inward from the edge
        img.data[k + 1] = Math.round(255 * (0.5 - ny * m * 0.5));
        img.data[k + 2] = 128; img.data[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL();
  }

  function cssGlassOn(el, light) {
    const r = el.getBoundingClientRect();
    const w = Math.round(r.width), h = Math.round(r.height);
    if (w < 8 || h < 8) return;
    let it = css.items.get(el);
    if (!it) {
      it = { prev: { bg: el.style.getPropertyValue('background'), bf: el.style.getPropertyValue('backdrop-filter'), wbf: el.style.getPropertyValue('-webkit-backdrop-filter'), bs: el.style.getPropertyValue('box-shadow') }, w: 0, h: 0, light: null, id: 'lgf-' + (++css.n) };
      css.items.set(el, it);
    }
    if (it.w === w && it.h === h && it.light === light) return;
    it.w = w; it.h = h; it.light = light;
    const radius = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2, w / 2);
    let bf;
    if (chromium) {
      const svg = ensureSvg();
      const old = svg.querySelector('#' + it.id); if (old) old.remove();
      const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
      f.setAttribute('id', it.id); f.setAttribute('x', '0'); f.setAttribute('y', '0');
      f.setAttribute('width', '100%'); f.setAttribute('height', '100%');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      const ch = (sc, mat, id) =>
        '<feDisplacementMap in="SourceGraphic" in2="map" scale="' + sc + '" xChannelSelector="R" yChannelSelector="G" result="d' + id + '"/>' +
        '<feColorMatrix in="d' + id + '" type="matrix" values="' + mat + '" result="' + id + '"/>';
      f.innerHTML = '<feImage href="' + displacementMap(w, h, radius, Math.min(30, h * 0.5)) + '" x="0" y="0" width="' + w + '" height="' + h + '" result="map"/>' +
        ch(34 * 0.92, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'R') +
        ch(34,        '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'G') +
        ch(34 * 1.08, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'B') +
        '<feBlend in="R" in2="G" mode="screen" result="RG"/><feBlend in="RG" in2="B" mode="screen"/>';
      svg.firstChild.appendChild(f);
      bf = 'url(#' + it.id + ') blur(1px) saturate(1.7) brightness(1.06)';
    } else {
      bf = 'blur(16px) saturate(1.7) brightness(1.06)';
    }
    IMP(el, 'background', light ? 'rgba(255,255,255,.45)' : 'rgba(8,12,24,.42)');
    IMP(el, 'backdrop-filter', bf);
    IMP(el, '-webkit-backdrop-filter', bf);
    IMP(el, 'box-shadow', 'inset 0 0 0 1px rgba(255,255,255,.24), inset 0 1px 0 rgba(255,255,255,.42), 0 10px 30px rgba(0,0,0,.28)');
  }

  function cssTintOn(el, dark) {
    if (css.items.has(el)) return;
    const c = chromeOf(el, dark);
    css.items.set(el, { prev: { bg: el.style.getPropertyValue('background'), bf: el.style.getPropertyValue('backdrop-filter'), wbf: el.style.getPropertyValue('-webkit-backdrop-filter'), bs: el.style.getPropertyValue('box-shadow') }, w: 0, h: 0, light: null, id: null });
    IMP(el, 'background', c && c.tint ? 'rgba(' + c.tint + ')' : 'rgba(255,255,255,.1)');
    IMP(el, 'box-shadow', 'inset 0 0 0 1px rgba(255,255,255,.2), inset 0 1px 0 rgba(255,255,255,.35)');
  }

  function cssRestore(el, it) {
    RESTORE(el, 'background', it.prev.bg); RESTORE(el, 'backdrop-filter', it.prev.bf);
    RESTORE(el, '-webkit-backdrop-filter', it.prev.wbf); RESTORE(el, 'box-shadow', it.prev.bs);
  }

  function cssGlassOffAll() {
    css.items.forEach((it, el) => {
      cssRestore(el, it);
      if (it.id && css.svg) { const f = css.svg.querySelector('#' + it.id); if (f) f.remove(); }
    });
    css.items.clear();
  }

  // ---------- main pass ----------
  function pass() {
    raf = 0;
    if (!running) return;
    const dark = root.classList.contains('dark');
    const light = !dark;
    if (light !== lastLight) { clearMarks(); cssGlassOffAll(); chromeCache = new WeakMap(); }

    // The quiz map is opaque DOM above the glow: WebGL has nothing to refract there.
    const mapUp = [...document.querySelectorAll('.leaflet-container')].some(visible);
    const on = !root.classList.contains('launch-locked');
    area.style.display = on && !mapUp ? 'block' : 'none';
    root.classList.toggle('lg-on', on);
    if (!on) { clearMarks(); cssGlassOffAll(); return; }

    if (mapUp) {
      clearMarks();
      const seen = new Set();
      document.querySelectorAll(QUIZ_GLASS).forEach((el) => { if (visible(el)) { cssGlassOn(el, light); seen.add(el); } });
      document.querySelectorAll(QUIZ_PARTS).forEach((el) => { if (visible(el)) { cssTintOn(el, dark); seen.add(el); } });
      css.items.forEach((it, el) => { if (!seen.has(el)) { cssRestore(el, it); css.items.delete(el); } });
      lastLight = light;
      return;
    }
    cssGlassOffAll();

    if (!glass) {
      glass = createLiquidGlass(area, Object.assign({}, SITE.glass || {}, { scope: document.body }));
      lastLight = null;
      requestAnimationFrame(() => requestAnimationFrame(() => { if (area) area.style.opacity = '1'; }));
    }
    if (light !== lastLight) { glass.set({ lightTheme: light }); lastLight = light; }

    const chosen = new Map();   // el -> { tint, pill }
    document.querySelectorAll(CONTAINERS).forEach((el) => {
      if (chosen.size < MAX_SHAPES && visible(el)) chosen.set(el, { tint: null, pill: false });
    });
    document.querySelectorAll(CONTROLS).forEach((el) => {
      if (chosen.size >= MAX_SHAPES || chosen.has(el) || el.closest('.leaflet-container') || !visible(el)) return;
      if (getComputedStyle(el).pointerEvents === 'none') return;   // hidden helpers, decorative stand-ins
      const range = el.matches('input[type=range]');
      if (el.hasAttribute('data-glass')) { chosen.set(el, { keep: true }); return; }
      const c = chromeOf(el, dark);
      if (!c && !range) return;
      chosen.set(el, { tint: c ? c.tint : null, pill: range });
    });

    document.querySelectorAll('[data-glass]').forEach((el) => {
      if (!chosen.has(el)) { el.removeAttribute('data-glass'); el.removeAttribute('data-glass-tint'); el.removeAttribute('data-glass-radius'); }
    });
    chosen.forEach((info, el) => {
      if (info.keep || el.hasAttribute('data-glass')) return;
      if (info.tint) el.setAttribute('data-glass-tint', info.tint);
      if (info.pill) el.setAttribute('data-glass-radius', 'pill');
      el.setAttribute('data-glass', '');
    });
  }

  function request() { if (running && !raf) raf = requestAnimationFrame(pass); }

  const mo = new MutationObserver(request);
  const onVis = () => { if (!document.hidden) request(); };

  function start() {
    if (running) return;
    running = true;
    injectCSS();
    area = document.createElement('div');
    area.id = 'liquid-glass-bg';
    area.setAttribute('aria-hidden', 'true');
    area.style.cssText = 'position:fixed;inset:0;z-index:0;pointer-events:none;display:none;opacity:0;transition:opacity .6s ease;';
    const particles = document.getElementById('particles-bg');
    if (particles) particles.after(area); else document.body.prepend(area);
    mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('scroll', request, { capture: true, passive: true });
    window.addEventListener('resize', request);
    document.addEventListener('visibilitychange', onVis);
    timer = setInterval(request, 500);
    request();
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf); raf = 0;
    clearInterval(timer);
    mo.disconnect();
    document.removeEventListener('scroll', request, true);
    window.removeEventListener('resize', request);
    document.removeEventListener('visibilitychange', onVis);
    clearMarks();
    cssGlassOffAll();
    if (glass) { glass.destroy(); glass = null; }
    if (area) { area.remove(); area = null; }
    root.classList.remove('lg-on');
    lastLight = null;
  }

  window.HeroLiquidGlass = { start, stop };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
})();
