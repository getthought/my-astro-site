// The practice sheet: paint laid down one hair at a time, in WebGL 2 with no libraries.
// Every hair of the brush draws its own ribbon of paint. It carries its own color and runs dry on its own.
// A coarse copy of the sheet is kept outside the graphics card, so hairs know what wet paint they are crossing.
import { BRUSHES } from './brushes.js';

// ---- Things worth tuning -------------------------------------------------
const MAX_PIXELS = 2600000; // keeps large, sharp screens smooth
const CELL = 4; // size of a cell in the coarse copy, in CSS pixels
const STEP = 2.5; // how far a hair moves between updates, in CSS pixels
const PICKUP = 0.05; // how readily a loaded hair takes on the color it crosses
const RENEW = 0.012; // how fast fresh paint from higher up the brush replaces it
const UNDO = 5;
const FLOATS = 17; // numbers per ribbon
const BATCH = 6000; // ribbons per draw
// ---------------------------------------------------------------------------

const toPigment = (hex) =>
  [1, 3, 5].map((i) => {
    const c = Math.min(0.985, Math.max(parseInt(hex.slice(i, i + 2), 16) / 255, 0.06)) ** 2.2;
    return ((1 - c) ** 2 / (2 * c)) ** 0.5;
  });
function randomFrom(seed) {
  let s = (seed * 7919 + 17) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
/** The shortest way from one angle to another, for a brush that looks the same turned half way round. */
const halfTurn = (a) => a - Math.PI * Math.round(a / Math.PI);

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
// The tooth of the paper. A nearly empty brush only reaches its high spots.
float tooth(vec2 u){ return .55*noise(u*.42)+.3*noise(u*.95+7.)+.15*noise(u*.16+3.); }
`;
const RIBBON_VERT = `#version 300 es
layout(location=0) in vec4 ends; layout(location=1) in vec4 sides; layout(location=2) in vec4 paint;
layout(location=3) in vec4 body; layout(location=4) in float watery;
uniform vec2 size; out vec2 at; out float side; flat out vec4 P; flat out vec4 B; flat out float Wa;
void main(){
  float s=gl_VertexID%2==0?-1.:1.; bool last=gl_VertexID>1;
  vec2 p=(last?ends.zw:ends.xy)+(last?sides.zw:sides.xy)*s;
  at=p; side=s; P=paint; B=body; Wa=watery;
  gl_Position=vec4(p.x/size.x*2.-1.,1.-p.y/size.y*2.,0,1);
}`;
const RIBBON_FRAG = HEAD + `
in vec2 at; in float side; flat in vec4 P; flat in vec4 B; flat in float Wa;
layout(location=0) out vec4 o; layout(location=1) out vec4 oh;
void main(){
  float across=1.-side*side, load=B.y;
  float full=smoothstep(.35,.85,load);
  float t=tooth(at);
  float reach=mix(smoothstep(.72-load*.85,.86-load*.85,t),1.,full);
  float a=P.a*smoothstep(0.,.55,across)*reach;
  if(a<.004) discard;
  o=vec4(P.rgb,a);
  // Thin paint lies flat. Thick paint stands up where the hairs were.
  oh=vec4(B.x*(.35+.65*sqrt(across))*(.6+.4*load),0,0,min(1.,a*mix(1.,.6,Wa)));
}`;
const SHOW_VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`;
const SHOW_FRAG = HEAD + `
uniform sampler2D paint, height; uniform vec2 pixels; uniform float dpr; out vec4 o;
vec3 toRGB(vec3 k){ k=max(k,0.); k*=k; return pow(1.+k-sqrt(k*k+2.*k),vec3(1./2.2)); }
float H(vec2 u){ return texture(height,u).r; }
void main(){
  vec2 u=gl_FragCoord.xy/pixels, e=max(1.,dpr)*.75/pixels;
  vec2 css=vec2(gl_FragCoord.x,pixels.y-gl_FragCoord.y)/dpr;
  vec3 col=toRGB(texture(paint,u).rgb);
  float h=H(u), grain=tooth(css)-tooth(css+vec2(.8,.9));
  vec2 g=vec2(H(u+vec2(e.x,0))-H(u-vec2(e.x,0)),H(u+vec2(0,e.y))-H(u-vec2(0,e.y)))*1.25;
  vec3 n=normalize(vec3(-g,1.)), light=normalize(vec3(-.45,.65,.75));
  col*=mix(1.,clamp(dot(n,light)/light.z,.5,1.28),.6);
  col*=1.+.07*grain*(1.-smoothstep(.1,.6,h));
  vec3 half0=normalize(light+vec3(0,0,1));
  col+=max(0.,pow(max(dot(n,half0),0.),46.)-pow(half0.z,46.))*.5*smoothstep(.1,.6,h);
  o=vec4(col,1.);
}`;

/** Paper to paint on. Returns null where the browser can't run it. */
export function paintSheet(canvas, paper = '#f7f5ef') {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) return null;
  gl.getExtension('EXT_float_blend');

  const program = (vert, frag) => {
    const p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  };
  const ribbon = program(RIBBON_VERT, RIBBON_FRAG),
    look = program(SHOW_VERT, SHOW_FRAG);
  const at = (p, name) => gl.getUniformLocation(p, name);
  const sizeAt = at(ribbon, 'size'),
    pixelsAt = at(look, 'pixels'),
    dprAt = at(look, 'dpr');
  gl.useProgram(look);
  gl.uniform1i(at(look, 'paint'), 0);
  gl.uniform1i(at(look, 'height'), 1);

  const data = new Float32Array(BATCH * FLOATS),
    buffer = gl.createBuffer(),
    ribbons = gl.createVertexArray(),
    nothing = gl.createVertexArray();
  gl.bindVertexArray(ribbons);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  [4, 4, 4, 4, 1].forEach((count, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, count, gl.FLOAT, false, FLOATS * 4, i * 16);
    gl.vertexAttribDivisor(i, 1);
  });

  const blank = toPigment(paper);
  let W = 0, // in CSS pixels
    H = 0,
    dpr = 1,
    layer = null,
    cols = 0,
    rows = 0,
    cells = null, // pigment and wetness: r, g, b, wet
    waiting = 0,
    past = [];

  function newLayer(w, h) {
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    const textures = [0, 1].map((i) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      return t;
    });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    const l = { fbo, textures, w, h };
    wash(l);
    return l;
  }
  function wash(l) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
    gl.clearBufferfv(gl.COLOR, 0, [...blank, 1]);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]);
  }
  function free(l) {
    l.textures.forEach((t) => gl.deleteTexture(t));
    gl.deleteFramebuffer(l.fbo);
  }
  /** Copy paint across, lined up at the top left. */
  function copy(from, to) {
    const w = Math.min(from.w, to.w),
      h = Math.min(from.h, to.h);
    // Texture by texture: switching draw buffers to blit them can leave a layer that no longer takes paint.
    gl.bindFramebuffer(gl.FRAMEBUFFER, from.fbo);
    to.textures.forEach((t, i) => {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, to.h - h, 0, from.h - h, w, h);
    });
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
  }
  const newCells = () => {
    const c = new Float32Array(cols * rows * 4);
    for (let i = 0; i < c.length; i += 4) c.set(blank, i);
    return c;
  };

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h || (w === W && h === H)) return;
    flush();
    if (!W) dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(MAX_PIXELS / (w * h))); // kept, so paint stays its size
    const old = layer && { layer, cells, cols, rows };
    W = w;
    H = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    layer = newLayer(canvas.width, canvas.height);
    cols = Math.ceil(w / CELL);
    rows = Math.ceil(h / CELL);
    cells = newCells();
    if (old) {
      copy(old.layer, layer);
      const across = Math.min(cols, old.cols) * 4;
      for (let y = 0; y < Math.min(rows, old.rows); y++) cells.set(old.cells.subarray(y * old.cols * 4, y * old.cols * 4 + across), y * cols * 4);
      free(old.layer);
      past.forEach((p) => free(p.layer));
      past = [];
    }
    show();
  }

  function flush() {
    if (!waiting) return;
    gl.useProgram(ribbon);
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.fbo);
    gl.viewport(0, 0, layer.w, layer.h);
    gl.uniform2f(sizeAt, layer.w / dpr, layer.h / dpr);
    gl.bindVertexArray(ribbons);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, waiting * FLOATS);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, waiting);
    gl.disable(gl.BLEND);
    waiting = 0;
  }
  function show() {
    if (!layer) return;
    flush();
    gl.useProgram(look);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindVertexArray(nothing);
    layer.textures.forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.uniform2f(pixelsAt, canvas.width, canvas.height);
    gl.uniform1f(dprAt, dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let strokes = 0;
  /**
   * Put a brush to the paper.
   * hex: its paint, or null for a clean, dry brush, which only moves the paint already there.
   * hold: 'broad' and 'edge' follow the stroke. 'slant' stays at 45 degrees, and a function gives an angle that can
   * change on the way, so the width comes from the direction of the stroke. load: how full it is, up to 1.
   * strength: how much pigment is in watery paint, up to 1.
   * centered: keep whatever part of a slanted brush touches the paper under the hand. Otherwise the middle of the
   * whole brush is, and a light press marks well to one side.
   * lag: how much of the brush's own lag to keep, from 0 to 1.
   */
  function stroke({ id, hex, radius: R, hold = 'broad', watery, load = 1, strength = 1, centered = false, lag: trailing = 1, seed = ++strokes }) {
    const brush = BRUSHES[id],
      rnd = randomFrom(seed),
      clean = !hex,
      pigment = hex ? toPigment(hex) : [0, 0, 0],
      k = Math.min(2.2, Math.max(0.5, R / brush.half)),
      // A bigger brush has more hairs, and slightly thicker marks.
      hairs = brush.hairs(k ** 0.8, rnd).map((h) => ({
        ...h,
        r: pigment[0],
        g: pigment[1],
        b: pigment[2],
        load: clean ? 0 : load * (0.8 + 0.4 * rnd()),
        stamina: 0.55 + 0.9 * rnd(),
        ridge: 0.35 + 0.65 * rnd(),
        x: 0,
        y: 0,
        nx: 0,
        ny: 0,
        down: false,
      })),
      fat = brush.hair * k ** 0.35 * (watery ? 1.25 : 1),
      alpha = clean ? 0.32 : watery ? (brush.dense ? 0.72 : brush.soft ? 0.085 : 0.2) : 0.86,
      held = !brush.flat ? null : hold === 'slant' ? () => -Math.PI / 4 : typeof hold === 'function' ? hold : null,
      thick = watery ? 0.07 : 0.9 * (brush.thick ?? 1);
    let x = 0, // where the tip is, which trails the hand a little
      y = 0,
      hx = 0,
      hy = 0,
      angle = null,
      across = null, // for a held brush: 1 moving broad side first, 0 along its edge
      begun = false,
      gone = 0;

    /** The middle of the hairs that reach the paper, in the brush's own measures. */
    function middle(p) {
      let u = 0,
        v = 0,
        all = 0,
        first = hairs[0];
      for (const h of hairs) {
        if (h.touch < first.touch) first = h;
        const w = Math.min(1, Math.max(0, (p * 1.06 - h.touch) * 20));
        u += h.u * w;
        v += h.v * w;
        all += w;
      }
      return all > 0.01 ? [u / all, v / all] : [first.u, first.v];
    }

    function lay(nx, ny, p, dx, dy) {
      const far = Math.hypot(nx - x, ny - y);
      const want = !brush.flat ? Math.atan2(dy, dx) + Math.PI / 2 : held ? held() : Math.atan2(dy, dx) + (hold === 'edge' ? 0 : Math.PI / 2);
      if (angle === null) angle = want;
      else angle += halfTurn(want - angle) * Math.min(1, (far / (R * 0.55 + 3)) * 1.1);
      x = nx;
      y = ny;
      gone += far;
      const ax = Math.cos(angle),
        ay = Math.sin(angle),
        way = -ay * dx + ax * dy;
      // A held brush eases from one side to the other as the stroke turns, so its hairs never jump.
      if (held) across = across === null ? way : across + (way - across) * Math.min(1, far / (R * 0.8 + 3));
      // Back, away from where the stroke is going.
      const side = held ? (across > 0 ? -1 : 1) : way > 0 ? -1 : 1,
        deep = held ? Math.abs(across) : 1,
        bx = -ay * side,
        by = ax * side,
        spread = brush.pointed ? 0.3 + 0.7 * p : 0.88 + 0.12 * p,
        // Hairs mark at right angles to their path.
        sx = -dy,
        sy = dx,
        [mu, mv] = centered && brush.slanted ? middle(p) : [0, 0];
      for (const h of hairs) {
        const push = p * 1.06 - h.touch;
        const px = x + (ax * (h.u - mu) + bx * (h.v - mv) * deep) * spread * R,
          py = y + (ay * (h.u - mu) + by * (h.v - mv) * deep) * spread * R;
        // The rounded end of a filbert starts a stroke as round as it finishes one.
        if (push <= 0 || (brush.oval && gone < h.v * R * 1.7 * deep)) {
          h.down = false;
          continue;
        }
        const w = fat * (0.55 + 0.45 * Math.min(1, push * 3)),
          ex = sx * w,
          ey = sy * w;
        if (h.down) {
          const cx = (px / CELL) | 0,
            cy = (py / CELL) | 0,
            on = px >= 0 && py >= 0 && cx < cols && cy < rows,
            i = (cy * cols + cx) * 4,
            wet = on ? cells[i + 3] : 0;
          if (clean) {
            // An empty hair fills up with what it touches, and gives it back further on.
            const take = 0.2 * wet;
            h.r += (cells[i] - h.r) * (h.load < 0.02 ? 1 : take) || 0;
            h.g += (cells[i + 1] - h.g) * (h.load < 0.02 ? 1 : take) || 0;
            h.b += (cells[i + 2] - h.b) * (h.load < 0.02 ? 1 : take) || 0;
            h.load += (wet - h.load) * (wet > h.load ? 0.3 : 0.035);
          } else {
            const take = PICKUP * wet * (0.4 + 1.2 * h.ridge),
              back = RENEW * h.load;
            if (on) {
              h.r += (cells[i] - h.r) * take + (pigment[0] - h.r) * back;
              h.g += (cells[i + 1] - h.g) * take + (pigment[1] - h.g) * back;
              h.b += (cells[i + 2] - h.b) * take + (pigment[2] - h.b) * back;
            }
            h.load = Math.max(0, h.load - far / (brush.reach * h.stamina * (0.6 + 0.4 * k)));
          }
          const a = alpha * (clean ? h.load : 1) * (watery ? (0.45 + 0.55 * h.load) * strength : 1);
          if (h.load > 0.015 && a > 0.004) {
            if (waiting === BATCH) flush();
            const o = waiting++ * FLOATS;
            data[o] = h.x;
            data[o + 1] = h.y;
            data[o + 2] = px;
            data[o + 3] = py;
            data[o + 4] = h.nx;
            data[o + 5] = h.ny;
            data[o + 6] = ex;
            data[o + 7] = ey;
            data[o + 8] = h.r;
            data[o + 9] = h.g;
            data[o + 10] = h.b;
            data[o + 11] = a;
            data[o + 12] = thick * h.ridge * (clean ? 0.45 : 1);
            data[o + 13] = clean || watery ? Math.max(h.load, brush.soft ? 0.8 : 0.3) : h.load;
            data[o + 14] = data[o + 15] = 0;
            data[o + 16] = watery ? 1 : 0;
            if (on) {
              const mix = a * Math.min(1, 0.3 + h.load);
              cells[i] += (h.r - cells[i]) * mix;
              cells[i + 1] += (h.g - cells[i + 1]) * mix;
              cells[i + 2] += (h.b - cells[i + 2]) * mix;
              if (!clean) cells[i + 3] = Math.min(1, wet + mix);
            }
          }
        }
        h.x = px;
        h.y = py;
        h.nx = ex;
        h.ny = ey;
        h.down = true;
      }
    }

    return {
      /** The hand moves to a point, pressing from 0 to 1. */
      to(tx, ty, p) {
        if (!begun) {
          x = hx = tx;
          y = hy = ty;
          begun = true;
          return;
        }
        const far = Math.hypot(tx - hx, ty - hy),
          n = Math.max(1, Math.ceil(far / STEP)),
          fx = hx,
          fy = hy;
        for (let i = 1; i <= n; i++) {
          hx = fx + ((tx - fx) * i) / n;
          hy = fy + ((ty - fy) * i) / n;
          const lag = trailing * brush.lag * Math.min(1, R / brush.half),
            ox = hx - x,
            oy = hy - y,
            off = Math.hypot(ox, oy);
          const go = off - lag;
          if (go < 0.8) continue;
          lay(x + (ox / off) * go, y + (oy / off) * go, p, ox / off, oy / off);
        }
      },
      /** Lift off. Long hair that was trailing behind catches up with the hand. */
      end(p) {
        const ox = hx - x,
          oy = hy - y,
          off = Math.hypot(ox, oy);
        if (!gone || off < 1) return;
        const [fx, fy, n] = [x, y, Math.ceil(off / STEP)];
        for (let i = 1; i <= n; i++) lay(fx + (ox * i) / n, fy + (oy * i) / n, p, ox / off, oy / off);
      },
      /** Press and lift without moving: the print of the brush. */
      dab(p) {
        if (gone > 0) return;
        const cx = x;
        angle = held ? held() : hold === 'edge' ? Math.PI / 2 : 0;
        const long = Math.max(5, R * (brush.oval ? 1.7 : 0.3)); // a rounded tip needs a little drag to print whole
        const top = (y -= brush.oval ? long / 3 : 0);
        for (let i = 0; i <= long; i += 1.5) lay(cx, top + i, p, 0, 1);
      },
      get at() {
        return { x, y, axis: angle === null ? null : [Math.cos(angle), Math.sin(angle)], gone };
      },
    };
  }

  function remember() {
    flush();
    const l = newLayer(layer.w, layer.h);
    copy(layer, l);
    past.push({ layer: l, cells: cells.slice() });
    if (past.length > UNDO) free(past.shift().layer);
  }
  return {
    stroke,
    show,
    resize,
    remember,
    undo() {
      const p = past.pop();
      if (!p) return;
      waiting = 0;
      free(layer);
      ({ layer, cells } = p);
      show();
    },
    clear() {
      waiting = 0;
      wash(layer);
      cells = newCells();
      show();
    },
    get canUndo() {
      return past.length > 0;
    },
    get size() {
      return [W, H];
    },
  };
}
