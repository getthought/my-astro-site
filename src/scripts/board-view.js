// Lights the mixing board on the graphics card, at the screen's full resolution.
// The board's specks are coarser than the screen's pixels, so the thickness is smoothed between them
// before the light is worked out. Where WebGL 2 is missing, Board.render draws a plainer version.
import { COUNT, mixInto } from './pigment.js';

const VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`;

const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D color, height; uniform vec2 grid, view; uniform float unit;
out vec4 o;
// Four blended lookups give a smooth (cubic B-spline) surface.
float raw(vec2 p){
  p=p-.5; vec2 f=fract(p); p-=f;
  vec2 f2=f*f, f3=f2*f, i=1.-f;
  vec2 w0=i*i*i/6., w1=(4.-6.*f2+3.*f3)/6., w3=f3/6., w2=1.-w0-w1-w3;
  vec2 a=w0+w1, b=w2+w3, s=p-.5+w1/a, t=p+1.5+w3/b;
  vec4 h=vec4(texture(height,(s+0.)/grid).r, texture(height,vec2(t.x,s.y)/grid).r,
              texture(height,vec2(s.x,t.y)/grid).r, texture(height,t/grid).r);
  return mix(mix(h.w,h.z,a.x),mix(h.y,h.x,a.x),a.y);
}
// Thick paint rounds off instead of towering.
float lift(vec2 p){ float h=raw(p); return 2.2*(1.-exp(-h/2.2)); }
void main(){
  vec2 p=vec2(gl_FragCoord.x,view.y-gl_FragCoord.y)/view*grid;
  float h=raw(p), up=lift(p), e=.6;
  float cover=smoothstep(.035,.11,h);
  // Shadow falls down and to the right of thicker paint.
  float s=unit*2.2;
  float over=max(max(lift(p-vec2(1.,1.2)*s)-up,.8*(lift(p-vec2(2.1,2.5)*s)-up)),.6*(lift(p-vec2(3.4,4.)*s)-up));
  float shade=clamp(over*.36,0.,.42);
  if(cover<=0.){ o=vec4(0,0,0,shade); return; }
  vec2 g=vec2(lift(p+vec2(e,0))-lift(p-vec2(e,0)), lift(p+vec2(0,e))-lift(p-vec2(0,e)))/(2.*e)/unit;
  vec3 n=normalize(vec3(-g*1.9,1.));
  vec3 l=normalize(vec3(-.55,-.7,.9)), eye=vec3(0,0,1);
  vec4 c=texture(color,p/grid);
  vec3 paint=pow(c.rgb/max(c.a,1e-3),vec3(2.2));
  float flat_=l.z, lit=dot(n,l);
  vec3 lin=paint*clamp(1.+(lit-flat_)*.95,.42,1.35)*(1.-shade*.75);
  // A lamp's sharp glint, a soft sheen around it, and a pale window reflected in slopes that face it.
  vec3 half_=normalize(l+eye);
  float glint=pow(max(dot(n,half_),0.),90.), sheen=pow(max(dot(n,half_),0.),14.);
  float base=pow(half_.z,14.);
  float window=smoothstep(.16,.3,-n.x*.4-n.y*.92)*smoothstep(.62,.46,-n.x*.4-n.y*.92);
  lin+=(glint*.6+max(0.,sheen-base)*.1+window*.045)*(1.-shade*2.);
  vec3 rgb=pow(clamp(lin,0.,1.),vec3(1./2.2));
  float a=cover+shade*(1.-cover);
  o=vec4(rgb*cover,a);
}`;

/** Returns draw(board), or null if this browser can't. */
export function lightBoard(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  let program, at, textures;
  let grid = null; // the board the textures were made for

  function setUp() {
    program = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, VERT],
      [gl.FRAGMENT_SHADER, FRAG],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) console.error(gl.getProgramInfoLog(program));
    at = Object.fromEntries(['color', 'height', 'grid', 'view', 'unit'].map((name) => [name, gl.getUniformLocation(program, name)]));
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    textures = [0, 1].map(() => gl.createTexture());
    grid = null;
  }
  setUp();

  let latest = null;
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => {
    setUp();
    if (latest) draw(latest);
  });

  function draw(board) {
    latest = board;
    const { width, height, thick, paint, used } = board;
    if (gl.isContextLost()) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const across = Math.round(canvas.clientWidth * ratio),
      down = Math.round(canvas.clientHeight * ratio);
    let all = false;
    if (canvas.width !== across || canvas.height !== down) {
      canvas.width = across;
      canvas.height = down;
      all = true;
    }
    if (grid !== board) {
      grid = board;
      all = true;
      textures.forEach((texture, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, i ? gl.R16F : gl.RGBA8, width, height, 0, i ? gl.RED : gl.RGBA, i ? gl.FLOAT : gl.UNSIGNED_BYTE, null);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      });
    }
    if (all) board.markDirty(0, 0, width, height);
    if (!board.dirty) return;
    const x0 = Math.max(0, board.dirty[0]),
      y0 = Math.max(0, board.dirty[1]),
      x1 = Math.min(width, board.dirty[2]),
      y1 = Math.min(height, board.dirty[3]);
    board.dirty = null;
    const w = x1 - x0,
      h = y1 - y0;
    if (w <= 0 || h <= 0) return;

    // Color is weighted by whether a speck has paint, so bare specks don't darken the edges.
    const colors = new Uint8Array(w * h * 4);
    const rgb = [0, 0, 0];
    for (let y = y0, to = 0; y < y1; y++)
      for (let x = x0; x < x1; x++, to += 4) {
        const i = y * width + x;
        if (thick[i] < 0.004) continue;
        mixInto(rgb, paint, i * COUNT, used);
        colors[to] = rgb[0];
        colors[to + 1] = rgb[1];
        colors[to + 2] = rgb[2];
        colors[to + 3] = 255;
      }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures[0]);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, colors);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, textures[1]);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, width);
    gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, x0);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RED, gl.FLOAT, thick);
    for (const k of [gl.UNPACK_ROW_LENGTH, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS]) gl.pixelStorei(k, 0);

    // Redraw only around the change. Light and shadow reach a little past it.
    const unit = 1 / board.cell; // specks in a CSS pixel
    const reach = Math.ceil(10 * unit) + 3,
      sx = canvas.width / width,
      sy = canvas.height / height;
    const left = Math.max(0, Math.floor((x0 - reach) * sx)),
      right = Math.min(canvas.width, Math.ceil((x1 + reach) * sx)),
      top = Math.max(0, Math.floor((y0 - reach) * sy)),
      bottom = Math.min(canvas.height, Math.ceil((y1 + reach) * sy));
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(left, canvas.height - bottom, right - left, bottom - top);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(program);
    gl.uniform1i(at.color, 0);
    gl.uniform1i(at.height, 1);
    gl.uniform2f(at.grid, width, height);
    gl.uniform2f(at.view, canvas.width, canvas.height);
    gl.uniform1f(at.unit, unit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return draw;
}
