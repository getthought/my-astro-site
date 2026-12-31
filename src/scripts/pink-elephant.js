// The pink elephant hunt: an endless painted jungle, and the ocean inside the elephant.
// WebGL 2, no libraries. Tuning values come first, and the pictures are listed in public/pink-elephant/{art,sea}/manifest.json.
import { sketchbook } from './elephant-book.js';
// ---------- Things to tune ----------
const TUNE = {
  lightRadius: 450,        // size of the flashlight, in scene units (the scene is 1000 tall)
  darkness: 0.15,          // how much shows outside the light. 0 is black
  brushRelief: 1.7,        // how strongly light catches the brush strokes
  hideAside: [1300, 3400], // how far to the side the elephant hides
  hideDeep: [4.5, 7.5],     // and how deep. Holding down moves you about 1 deep per second
  paintTrail: 2900,        // pink paint starts showing up this far from the elephant
  comeCloser: 2.2,         // how strongly holding draws you toward an elephant you have spotted
  walkSpeed: 950,
  pushSpeed: 0.9,          // how fast holding down takes you deeper
  holdDelay: 170,          // milliseconds before a press counts as a hold
  dwell: 0.4,              // seconds the light must rest on something to find it
  zoneLength: 4.5,         // how deep each part of the jungle goes: green, blue moonlight, pink grove
  fireflies: 70,
  mist: 1,                 // 0 for none
  trailSeconds: 10,        // how long your light leaves glowing paint behind
  snakeEvery: [20, 38],    // seconds between snakes
  firstSight: 17,          // seconds before the elephant first walks through your view
  sightEvery: [16, 26],    // and between later sightings, if you lose it
  strollSpeed: [.08, .55], // how fast it walks away: at rest, and as a share of your own speed. Below 1 you always catch up
  animals: 0.20,           // chance of an animal in each patch of jungle, 0 to 1
  fishEvery: [9, 20],      // seconds between schools of fish, in the ocean
  bubbles: 34,
};
// The jungle is made of rows of plants, one behind another, that never run out.
// Distance 1 is right in front of you. Rows appear out of the haze at FAR and slip past you at NEAR.
const ROW = .34, NEAR = .42, FAR = 2.75;
// False finds. size: scale of the picture, lift: height off the ground, leave: how it goes [sideways, down, shrink]
const ANIMALS = {
  tiger:   {size:.56, lift:45,  leave:[0,60,.72],    line:'A tiger. Probably friendly.'},
  flamingo:{size:.60, lift:35,  leave:[-420,30,1],   line:'A flamingo. Right color, wrong animal.'},
  toucan:  {size:.46, lift:210, leave:[260,-620,.9], line:'A toucan. Impressive nose, but no trunk.'},
  frog:    {size:.42, lift:85,  leave:[330,-260,.8], line:'A tree frog. A little small for an elephant.'},
  sloth:   {size:.60, hang:true, leave:[0,-700,1],   line:'A sloth. It has been here all day.'},
};
const SEA_ANIMALS = {
  turtle:  {size:.60, lift:330, float:26, leave:[-620,-240,.8], line:'A sea turtle. In no hurry at all.',      met:'a sea turtle'},
  seahorse:{size:.46, lift:110, float:20, leave:[60,-520,.8],   line:'A seahorse. Very good posture.'},
  puffer:  {size:.44, lift:250, float:18, leave:[0,-40,1.45],   line:'A pufferfish. Slightly startled.',       met:'a pufferfish'},
  angler:  {size:.58, lift:200, float:14, leave:[420,120,.7],   line:'An anglerfish. That is not a flashlight.', met:'an anglerfish'},
  jelly:   {size:.56, lift:260, float:34, leave:[40,-760,.9],   line:'A jellyfish. Best admired from here.',   met:'a jellyfish'},
};
const STRANGER = {size:1, lift:0, leave:[200,60,.8], line:'Not an elephant.'};   // for animals you add
// ------------------------------------

const $ = id => document.getElementById(id), canvas = $('c');
const gl = canvas.getContext('webgl2', {alpha:false, antialias:false, powerPreference:'high-performance'});
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x,a,b) => Math.min(b, Math.max(a, x));
const mix = (a,b,t) => a + (b-a)*t;
const smooth = (a,b,x) => { x = clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); };
function hash(a, b, c = 0) {           // the same place always grows the same plants
  let h = Math.imul(a|0, 374761393) ^ Math.imul(b|0, 668265263) ^ Math.imul(c|0, 2147483647);
  h = Math.imul(h ^ h>>>13, 1274126177); h = Math.imul(h ^ h>>>16, 2246822519);
  return ((h ^ h>>>15)>>>0) / 4294967296;
}
function say(text) { $('note').textContent = text; $('note').hidden = false; clearTimeout(say.t); say.t = setTimeout(() => $('note').hidden = true, 5000); }

const VERT = `#version 300 es
layout(location=0) in vec2 g; layout(location=1) in vec2 meshUv; layout(location=2) in float meshA;
uniform vec4 rect; uniform vec2 view; uniform float flip, sway, rooted, elephant, ears; uniform int mode;
out vec2 uv; out vec2 pos; out float va;
void main(){
  va=1.;
  if(mode==1||mode==2||mode>=4){ pos=g; uv=meshUv; va=meshA; }
  else {
    uv=vec2(flip<0.?1.-g.x:g.x,g.y);
    float k=rooted>.5?1.-g.y:g.y; vec2 o=vec2(sway*k*k,0.);
    if(elephant>.5){ float e=smoothstep(.27,.0,g.x)+smoothstep(.74,.95,g.x); e*=smoothstep(.72,.5,g.y); o=vec2(-(g.x-.55)*e*ears*rect.z+sway*k*k,e*ears*18.); }
    pos=rect.xy+g*rect.zw+o;
  }
  gl_Position=vec4(pos.x/view.x*2.-1.,1.-pos.y/view.y*2.,0.,1.);
}`;
const FRAG = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; in vec2 pos; in float va; out vec4 col;
uniform sampler2D tex, noise; uniform vec2 light, texel; uniform float trim, radius, dark, relief, shade, haze, blur, flip, glow, fade, time, wet;
uniform vec3 flood, ambient, fog, hue, wetA, wetB, wetC; uniform vec4 tint; uniform mat3 zone; uniform int mode;
float lum(vec2 p){ vec4 c=texture(tex,p,blur); return dot(c.rgb,vec3(.35,.5,.15)); }
// the paint burst: 0 outside it, 1 inside, with fingers of paint along the edge
float burst(out float edge){
  edge=-1e4; if(flood.z<1.) return 0.;
  vec2 b=pos-flood.xy; float a=atan(b.y,b.x)/6.28318;
  float n=texture(noise,vec2(a*3.,flood.z*.00006)).r*.6+texture(noise,pos*.0013).r*.4;
  edge=flood.z*(.62+.72*n)-length(b); return smoothstep(0.,26.,edge);
}
void main(){
  vec2 d=light-pos; float r=length(d);
  if(mode==2){ float q=length(uv); float g=exp(-q*q*5.)*.55+exp(-q*q*70.)*1.4; col=vec4(hue*g*va*smoothstep(1.,.7,q),0.); return; }
  if(mode==6){                                   // mist, brightest where the light cuts through it
    float n=texture(noise,uv*vec2(.55,.8)+vec2(time*.012,0.)).r*texture(noise,uv*vec2(1.3,1.7)-vec2(time*.017,time*.004)).r*2.2;
    float low=smoothstep(.0,.75,gl_FragCoord.y<0.?0.:pos.y/shade)*(1.-smoothstep(.93,1.15,pos.y/shade)*.5), a=smoothstep(.12,.85,n)*low*fade;
    float beam=smoothstep(radius*1.25,0.,r); vec3 c=fog*(1.1+beam*7.); col=vec4(c*a,a*.30); return;
  }
  if(mode==8){                                   // a bubble
    float q=length(uv), w=smoothstep(1.,.94,q)*(smoothstep(.62,.97,q)*.75+.05)+smoothstep(.24,.1,length(uv-vec2(-.38,-.42)))*.9; col=vec4(hue*w*va,0.); return;
  }
  if(mode==9){                                   // light falling through the water
    float a=uv.x+pos.y*.00023, n=textureLod(noise,vec2(a*.9+time*.006,time*.011),0.).r*textureLod(noise,vec2(a*2.3-time*.009,.5+time*.007),0.).r*2.;
    col=vec4(hue*smoothstep(.34,1.05,n)*pow(max(1.-pos.y/shade,0.),1.3)*fade,0.); return;
  }
  if(mode==7){                                   // inside the elephant: ribs of paint, and a way out
    vec2 q=(pos-vec2(tint.x,tint.y))/shade; float a=atan(q.y,q.x)/6.28318, rr=length(q*vec2(1.,1.12));
    float ring=-log(rr+.045)*1.15+glow, n=textureLod(noise,vec2(a*2.,ring*.22),0.).r, b=textureLod(noise,vec2(a*5.,ring*1.9),0.).r;
    float rib=.5+.5*sin(ring*8.+n*5.+b*2.2), deep=smoothstep(0.,.85,rr);
    vec3 c=mix(vec3(.10,.015,.075),mix(vec3(.80,.20,.40),vec3(1.,.55,.60),b),rib*(.35+.65*b))*(.10+1.15*deep);
    c+=vec3(1.,.72,.35)*pow(max(rib*b,0.),6.)*.5*deep;
    float e=rr+(n-.5)*.16*smoothstep(0.,.2,haze)+(b-.5)*.05-haze*1.9;                 // edge of the opening
    c+=vec3(.10,.62,.72)*(exp(-max(e,0.)*5.)*.8+.14*(1.-deep))*smoothstep(0.,.12,haze);
    float hole=haze>.001?smoothstep(-.03,.03,e):1.; col=vec4(c,1.)*hole*fade; return;
  }
  if(mode==4){                                   // the glowing brush mark your light leaves behind
    float b=texture(noise,vec2(uv.x*.12,uv.y*.55+.5)).r, a=smoothstep(1.,.2,abs(uv.y)+(b-.4)*1.1)*(.35+b)*va*fade;
    col=vec4(mix(hue,vec3(1.,.78,.3),b)*a,a*.2); return;
  }
  vec4 t=mode==5?vec4(tint.rgb,1.):texture(tex,uv,blur); 
  if(trim>.5&&mode==0){ float k=texture(noise,vec2(uv.y*2.3,uv.x*.2)).r*.13; t*=smoothstep(k,k+.09,min(uv.x,1.-uv.x)); }   // a tree cut straight from the canvas gets a rough bark edge
  if(t.a*va<.004) discard;
  float l=mode==5?.4:lum(uv);
  t.rgb=mix(t.rgb,tint.rgb*(l*1.5+.12*t.a),mode==5?0.:tint.a);
  t.rgb=max(zone*t.rgb,0.);
  // read the brush strokes as height, so the light rakes across the paint
  vec2 n=mode==5?vec2(0.):vec2((l-lum(uv+vec2(texel.x,0.)))*flip,l-lum(uv+vec2(0.,texel.y)))*relief*3.;
  float beam=smoothstep(radius,radius*.12,r-(l-.2)*radius*.35), edge, lit=burst(edge);
  beam=mix(beam*beam*.55+beam*.45,1.,lit);
  vec3 L=normalize(vec3(d/max(mix(radius,1500.,lit),1.),.55)), N=normalize(vec3(n,1.));
  float rake=mix(1.,clamp(dot(N,L)/max(L.z,.35),.25,2.1),.75*(1.-lit*.55));
  vec3 warm=mix(vec3(1.18,1.06,.98),vec3(1.12,1.08,1.02),lit);
  vec3 c=t.rgb*(dark*ambient+beam*rake*warm*1.6+glow*(1.-beam))*shade;
  c+=t.a*beam*pow(max(dot(N,normalize(L+vec3(0,0,1))),0.),40.)*.05*relief*shade*l;
  c=mix(c,fog*(.25+beam)*t.a,haze);
  if(wet>0.&&lit>0.){                            // wet paint rolling out over everything
    float w=texture(noise,pos*.0021+7.).r, band=lit*(1.-smoothstep(90.,430.,edge))*wet;
    vec3 p=mix(wetA,wetB,smoothstep(.42,.62,w)); p=mix(p,wetC,smoothstep(60.,0.,edge)*.8);
    c=mix(c,p*(.45+l*1.1+rake*.22)*t.a,band*.88);
  }
  c=c/(1.+max(c-.75,0.)*.8);
  c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)*.012*t.a;
  col=vec4(max(c,0.),t.a)*fade*va;
}`;

const U = {};
let program;
function setup() {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(program, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)); gl.useProgram(program);
  const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) { const n = gl.getActiveUniform(program, i).name; U[n] = gl.getUniformLocation(program, n); }
  const N = 12, v = [], idx = [];
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) v.push(x/N, y/N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = y*(N+1)+x; idx.push(a, a+1, a+N+1, a+1, a+N+2, a+N+1); }
  setup.quad = gl.createVertexArray(); gl.bindVertexArray(setup.quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  // shapes that change every frame: the trunk, the snake, the light trail, fireflies
  setup.mesh = gl.createVertexArray(); gl.bindVertexArray(setup.mesh);
  setup.meshBuffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, setup.meshBuffer);
  [[0,2,0],[1,2,8],[2,1,16]].forEach(([at, n, off]) => { gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, n, gl.FLOAT, false, 20, off); });
  gl.bindVertexArray(setup.quad);
  // smooth tiling noise for mist and paint edges
  const Z = 256, val = new Float32Array(Z*Z);
  for (const [cells, amp] of [[6,.5],[13,.27],[29,.15],[61,.08]]) {
    const grid = Array.from({length:cells*cells}, (_, i) => hash(i, cells, 11));
    for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) {
      const gx = x/Z*cells, gy = y/Z*cells, ix = gx|0, iy = gy|0, fx = smooth(0,1,gx-ix), fy = smooth(0,1,gy-iy), at = (a, b) => grid[(b%cells)*cells + a%cells];
      val[y*Z+x] += amp*mix(mix(at(ix,iy), at(ix+1,iy), fx), mix(at(ix,iy+1), at(ix+1,iy+1), fx), fy);
    }
  }
  setup.noise = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, setup.noise);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, Z, Z, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from(val, v => clamp((v-.5)*1.7+.5,0,1)*255));
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.tex, 0); gl.uniform1i(U.noise, 1);
  setup.count = idx.length;
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(.012, .024, .028, 1);
}

// ---------- Pictures ----------
let art = {}; const parts = {};         // kind -> pictures in the world you are in, and the moving parts by name
async function picture(blob, kind, size, own = false, name = '') {
  const bmp = await createImageBitmap(blob, {premultiplyAlpha:'premultiply'});
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const pic = {tex, kind, w:size?.[0] ?? bmp.width, h:size?.[1] ?? bmp.height, px:bmp.width, py:bmp.height, own, name};
  bmp.close?.();
  return pic;
}
function add(pic) {
  const list = art[pic.kind] ??= [];
  if (pic.kind === 'animal' && pic.own) {   // your tiger replaces the stand-in tiger; a new animal joins the others
    pic.name = Object.keys(W.animals).find(n => pic.file.includes(n)) ?? '';
    art.animal = list.filter(p => p.own || p.name !== pic.name).concat(pic);
    return;
  }
  list.push(pic);
  // your pictures push out the stand-ins: five plants to clear those, one of anything else
  const own = list.filter(p => p.own);
  if (own.length >= (pic.kind === 'plant' ? 5 : 1)) art[pic.kind] = own;
}
// Drop your own transparent PNGs on the page to try them. The file name says what each one is.
const TARGET = {elephant:1090, plant:560, canopy:300, trunk:1290, splat:90, back:1000, floor:400, animal:430};
const kindOf = name => /elephant|octopus/i.test(name) ? 'elephant' : /animal|tiger|flamingo|toucan|frog|sloth|turtle|seahorse|puffer|angler|jelly/i.test(name) ? 'animal' : /vine|canopy|hang/i.test(name) ? 'canopy' : /trunk|tree|kelp/i.test(name) ? 'trunk' : /splat|drip|ink/i.test(name) ? 'splat' : /back/i.test(name) ? 'back' : /floor|ground/i.test(name) ? 'floor' : 'plant';
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', async e => {
  e.preventDefault();
  let n = 0;
  for (const f of e.dataTransfer?.files ?? []) {
    try { const pic = await picture(f, kindOf(f.name), null, true), k = TARGET[pic.kind]/pic.h; pic.w *= k; pic.h *= k; pic.file = f.name.toLowerCase(); add(pic); n++; } catch { /* not a picture */ }
  }
  say(n ? `${n} ${n === 1 ? 'picture' : 'pictures'} planted. They stay until you reload.` : 'Those files are not pictures. Try transparent PNGs.');
});

// ---------- State ----------
const S = {
  cam:0, vel:0, eye:0, deep:0, push:0, pushing:false, bob:0, home:{x:0, z:3}, misses:0, meet:null, gone:new Set(), met:new Set(), found:false, lit:0, dwell:0, finds:0, held:0, waited:0,
  foundT:0, part:0, trail:[], flies:[], bubbles:[], school:null, schoolIn:4, enter:null, drops:[], snake:null, snakeIn:11, walk:null, sightIn:TUNE.firstSight, path:[], spotted:false, chase:0, cover:1, seen:0, scent:1, nest:{x:0, z:3}, den:{x:0, z:3}, rumbleIn:3, tilt:{x:0, y:0}, tiltAim:{x:0, y:0}, wet:0, fast:0,
  light:{x:0, y:0}, aim:{x:0, y:0}, pointer:null, drag:null, keys:new Set(), touched:false, travelled:0, seed:Math.random()*1e6|0,
};
const book = sketchbook({button:$('book'), strip:$('strip'), dialog:$('pages'), sheet:$('sheet'), line:$('tally'), onClose:() => canvas.focus({preventScroll:true})});
window.jungle = {S, book, get art() { return art; }, get world() { return W.name; }, enter:async to => { if (to === 'jungle') travel(JUNGLE); else { await loadSea(); travel(SEA); } }, makeSound:(...a) => makeSound(...a), savePicture:() => savePicture(), TUNE, ANIMALS, goTo};     // handy in the browser console
let vw = 1778, vh = 1000, unit = 1, quality = Math.min(devicePixelRatio || 1, 1.5);
function resize() {
  const w = innerWidth, h = innerHeight;
  if (!w || !h) return;
  const ow = vw, oh = vh;
  vh = Math.max(1000, 700*h/w); vw = vh*w/h; unit = vh/h;   // tall phones see a taller slice
  for (const p of [S.light, S.aim]) { p.x *= vw/ow; p.y *= vh/oh; }
  canvas.width = Math.round(w*quality); canvas.height = Math.round(h*quality);
}
addEventListener('resize', resize);
function hide(dir = Math.random() < .5 ? -1 : 1, missed = false) {
  S.misses = missed ? S.misses + 1 : 0;   // walk past it and it hides nearer your path next time
  S.home = {x:S.cam + dir*mix(...TUNE.hideAside, Math.random())/(1 + S.misses), z:S.deep + mix(...TUNE.hideDeep, Math.random())};
  S.nest = {...S.home}; S.den = {...S.home}; S.walk = null; S.path = []; S.cover = 1; S.seen = 0; S.scent = 1;
}

// ---------- Growing the jungle ----------
// Each kind is dealt like a shuffled deck, so everything appears once before anything repeats.
function deal(list, layer, i) {
  const n = list.length, round = Math.floor(i/n), at = i - round*n;
  const order = [...list.keys()];
  for (let k = n-1; k > 0; k--) { const j = Math.floor(hash(round, layer*97 + k, S.seed)*(k+1)); [order[k], order[j]] = [order[j], order[k]]; }
  return list[order[at]];
}
// Each world has three parts. This is the jungle. Each recolors the paint a little and has its own darkness and haze.
const ZONES = [
  {m:[1,0,0, 0,1,0, 0,0,1],                   amb:[.75,1,1.25],   fog:[.025,.06,.065],  fly:[.85,1,.35]},
  {m:[.55,.12,0, .10,.78,.14, .16,.48,.95],   amb:[.9,1.7,3.3],   fog:[.03,.075,.155],  fly:[.45,.95,1]},
  {m:[.62,.72,.18, .27,.20,.18, .22,.38,.62], amb:[2.1,.95,1.6],  fog:[.13,.035,.09],   fly:[1,.55,.75]},
];
const SEA_ZONES = [                      // sunlit reef, violet deep, and the midnight water where everything glows
  {m:[.86,.04,0, .06,.98,.06, .08,.18,1.05],  amb:[.7,2.3,2.9],   fog:[.012,.105,.135], fly:[.5,1,.9],  bio:.03},
  {m:[.80,.10,.14, .08,.66,.18, .22,.30,1.10], amb:[1.6,1.5,3.8], fog:[.055,.045,.165], fly:[.9,.6,1],  bio:.05},
  {m:[.70,.10,.08, .10,.95,.10, .16,.30,1.10], amb:[.5,1.2,1.7],  fog:[.006,.035,.062], fly:[.25,1,.85], bio:.17},
];
const NONE = [0,0,0,0];
const JUNGLE = {name:'jungle', art, zones:ZONES, animals:ANIMALS, tint:NONE, sway:1, clear:[.012,.024,.028], bio:0, file:'pink elephant',
  wet:[[1,.27,.47],[1,.72,.2],[1,.62,.7]], drops:[NONE, NONE, [1,.70,.18,.92], [1,.80,.36,.9], [.20,.78,.72,.85]],
  title:'There is a pink elephant in here', clue:'Pink paint means you are getting close.', prize:'You found the elephant', on:'Keep exploring',
  spot:'There it goes.', ribbon:'A snake. Just hanging out.', ribbonMet:'a snake'};
const SEA = {name:'sea', art:{}, zones:SEA_ZONES, animals:SEA_ANIMALS, tint:[.62,.30,1,.95], sway:2.4, clear:[.006,.03,.05], file:'octopus',
  wet:[[.24,.12,.62],[.10,.62,.72],[.85,.45,1]], drops:[[.5,.28,1,.95],[.2,.85,.85,.9],[.16,.10,.42,.95],[.95,.42,.8,.9],[.62,.35,1,.92]],
  title:'There is an octopus down here', clue:'Violet ink means you are getting close.', prize:'You found the octopus', on:'Swim back to the jungle',
  spot:'There it goes.', ribbon:'An eel. Just passing through.', ribbonMet:'an eel'};
let W = JUNGLE, PLAIN = {...ZONES[0]};
const mixZone = (a, b, t) => ({m:a.m.map((v, i) => mix(v, b.m[i], t)), amb:a.amb.map((v, i) => mix(v, b.amb[i], t)), fog:a.fog.map((v, i) => mix(v, b.fog[i], t)), fly:a.fly.map((v, i) => mix(v, b.fly[i], t)), bio:mix(a.bio ?? 0, b.bio ?? 0, t)});
function zoneWeights(z) { const f = Math.max(0, z)/TUNE.zoneLength, i = Math.floor(f), t = smooth(.7, 1, f - i), w = [0,0,0]; w[i%3] += 1 - t; w[(i+1)%3] += t; return w; }
function zoneAt(z) {
  const f = Math.max(0, z)/TUNE.zoneLength, i = Math.floor(f);
  return mixZone(mixZone(W.zones[i%3], W.zones[(i+1)%3], smooth(.7, 1, f - i)), PLAIN, Math.max(.22, smooth(.2, 1, S.lit)));   // the ending shows the painting's own colors
}
let zoneNow = null;
function useZone(z) {
  if (z === zoneNow) return; zoneNow = z;
  const m = z.m; gl.uniformMatrix3fv(U.zone, false, [m[0],m[3],m[6], m[1],m[4],m[7], m[2],m[5],m[8]]);
  gl.uniform3fv(U.ambient, z.amb); gl.uniform3fv(U.fog, z.fog);
}
function mesh(mode, tex, v, o = {}) {        // v: x, y, u, v, alpha for each point
  if (!v.length) return;
  gl.bindVertexArray(setup.mesh); gl.bindBuffer(gl.ARRAY_BUFFER, setup.meshBuffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
  gl.uniform1i(U.mode, mode);
  if (tex) { gl.bindTexture(gl.TEXTURE_2D, tex.tex); gl.uniform2f(U.texel, 1.6/tex.px, 1.6/tex.py); }
  gl.uniform1f(U.flip, 1); gl.uniform1f(U.shade, o.shade ?? 1); gl.uniform1f(U.haze, o.haze ?? 0); gl.uniform1f(U.blur, o.blur ?? 0); gl.uniform1f(U.glow, o.glow ?? 0);
  gl.uniform1f(U.fade, o.fade ?? 1); gl.uniform1f(U.dark, TUNE.darkness*(o.dim ?? 1)); gl.uniform4fv(U.tint, o.tint ?? [0,0,0,0]); gl.uniform3fv(U.hue, o.hue ?? [1,1,1]);
  gl.drawArrays(o.strip === false ? gl.TRIANGLES : gl.TRIANGLE_STRIP, 0, v.length/5);
  gl.uniform1i(U.mode, 0); gl.bindVertexArray(setup.quad);
}
function glows(list, hue, mode = 2) {                   // soft dots of light: x, y, size, brightness
  const v = [];
  for (const [x, y, s, a] of list) for (const [u, w] of [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]]) v.push(x + u*s, y + w*s, u, w, a);
  mesh(mode, null, v, {strip:false, hue});
}
function draw(pic, x, y, w, h, o) {
  y += S.bob + S.tilt.y*18;
  if (x > vw+80 || x+w < -80 || y > vh+40 || y+h < -40) return;
  gl.bindTexture(gl.TEXTURE_2D, pic.tex);
  gl.uniform4f(U.rect, x, y, w, h);
  gl.uniform2f(U.texel, 1.6/pic.px, 1.6/pic.py);
  gl.uniform1f(U.flip, o.flip ?? 1); gl.uniform1f(U.sway, o.sway ?? 0); gl.uniform1f(U.rooted, o.hang ? 0 : 1);
  gl.uniform1f(U.shade, o.shade ?? 1); gl.uniform1f(U.haze, o.haze ?? 0); gl.uniform1f(U.blur, o.blur ?? 0);
  gl.uniform1f(U.dark, TUNE.darkness*(o.dim ?? 1)); gl.uniform1f(U.elephant, o.elephant ? 1 : 0); gl.uniform1f(U.trim, o.trim ? 1 : 0); gl.uniform1f(U.ears, o.ears ?? 0); gl.uniform1f(U.glow, o.glow ?? 0); gl.uniform1f(U.fade, o.fade ?? 1); gl.uniform4fv(U.tint, o.tint ?? NONE);
  gl.drawElements(gl.TRIANGLES, setup.count, gl.UNSIGNED_SHORT, 0);
}
// Perspective: something at distance d is drawn 1/d times its size, around a point on the horizon.
const ground = p => vh - 307 + 237*p;
const across = (x, p) => (x - S.eye)*p + vw/2;
function look(d) {                       // how a row looks at distance d
  const p = 1/d, near = smooth(1.2, 1.8, p);
  return {p, near, haze:smooth(1.05, FAR, d)*.36, shade:mix(1.08, .7, smooth(1, 2.6, d))*mix(1, .4, near), blur:near*3.5,
    fade:(1 - smooth(FAR - .4, FAR, d))*(1 - smooth(1.8, 1/NEAR, p))};
}
function elephantBox() {
  const pic = art.elephant?.[0], d = S.home.z - S.deep; if (!pic || d < (S.enter ? .05 : NEAR) || d > 3.6) return null;
  const v = look(d); v.fade = (1 - smooth(2.9, 3.6, d))*(1 - smooth(1.8, 1/NEAR, v.p)); v.haze = Math.min(v.haze, .32);   // big enough to see from further off than the plants
  if (S.enter) { v.fade = 1; v.haze = 0; }
  const s = .69*v.p*Math.min(1, vw/800), w = pic.w*s, h = pic.h*s;
  const x = across(S.home.x, v.p) - w*.55, y = ground(v.p) + (W === SEA ? -95 - 170*(1 - S.cover) - S.part*(vw < 800 ? 210 : 40) + (calm.matches ? 0 : Math.sin((S.time ?? 0)*.9)*16) : 50)*v.p - h;
  return {pic, d, v, x, y, w, h, fx:x + w*.55, fy:y + h*.38};
}
// The trunk is a ribbon along this line, in painting pixels. Lifting it bends the line, never stretches it.
const along = (pts, n) => {                  // n+1 evenly spaced points on a smooth curve
  const c = [], q = [pts[0], ...pts, pts.at(-1)];
  for (let i = 1; i < q.length - 2; i++) for (let k = 0; k < 20; k++) { const t = k/20, f = j => .5*(2*q[i][j] + (q[i+1][j]-q[i-1][j])*t + (2*q[i-1][j]-5*q[i][j]+4*q[i+1][j]-q[i+2][j])*t*t + (3*q[i][j]-q[i-1][j]-3*q[i+1][j]+q[i+2][j])*t*t*t); c.push([f(0), f(1)]); }
  c.push(pts.at(-1));
  const len = [0]; for (let i = 1; i < c.length; i++) len.push(len[i-1] + Math.hypot(c[i][0]-c[i-1][0], c[i][1]-c[i-1][1]));
  const out = []; for (let i = 0, j = 0; i <= n; i++) { const L = len.at(-1)*i/n; while (j < len.length-2 && len[j+1] < L) j++; const t = clamp((L-len[j])/(len[j+1]-len[j] || 1),0,1); out.push([mix(c[j][0],c[j+1][0],t), mix(c[j][1],c[j+1][1],t)]); }
  return {pts:out, step:len.at(-1)/n};
};
const headings = pts => { const a = []; for (let i = 0; i < pts.length-1; i++) { let h = Math.atan2(pts[i+1][1]-pts[i][1], pts[i+1][0]-pts[i][0]); if (i) while (h - a[i-1] > Math.PI) h -= 2*Math.PI; if (i) while (h - a[i-1] < -Math.PI) h += 2*Math.PI; a.push(h); } return a; };
const TRUNK = {n:44, origin:[858,238], size:[1114,1094]};
TRUNK.rest = along([[1517,560],[1526,700],[1536,830],[1552,960],[1576,1080],[1622,1178],[1705,1232],[1800,1212],[1872,1150],[1915,1090],[1948,1040]], TRUNK.n);
TRUNK.restA = headings(TRUNK.rest.pts);
TRUNK.upA = headings(along([[1517,560],[1532,680],[1580,775],[1680,808],[1780,750],[1842,625],[1872,485],[1892,345],[1932,225],[2005,150]], TRUNK.n).pts);
const cross = (pts, i) => { const a = pts[Math.max(0,i-1)], b = pts[Math.min(pts.length-1,i+1)], l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1; return [-(b[1]-a[1])/l, (b[0]-a[0])/l]; };
function trunkLine(t) {
  const {rest, restA, upA, n} = TRUNK, p = [rest.pts[0].slice()], ft = S.foundT, still = calm.matches;
  const lift = Math.max(S.enter?.open ?? 0, S.found ? smooth(.35, 1.25, ft)*(1 - smooth(3.3, 5.2, ft)*.86) : 0), blow = S.found && !still ? smooth(1.0,1.3,ft)*(1 - smooth(2.6,3.2,ft)) : 0;
  for (let i = 0; i < n; i++) {
    const s = i/n, k = smooth(0, 1, lift*1.5 - (1-s)*.5), a = mix(restA[i], upA[i], k) + (still ? 0 : (Math.sin(t*1.1 - s*3)*.10 + (S.walk ? Math.sin(S.walk.stride - s*1.6)*.20*S.walk.pace : 0) + Math.sin(t*27)*.05*blow)*s);
    p.push([p[i][0] + Math.cos(a)*rest.step, p[i][1] + Math.sin(a)*rest.step]);
  }
  return p;
}
function drawTrunk(b, y, t, o) {
  const {rest, n, origin, size} = TRUNK, line = trunkLine(t), k = b.w/size[0], v = [];
  for (let i = 0; i <= n; i++) {
    const w = mix(122, 74, i/n), a = cross(rest.pts, i), c = cross(line, i);
    const lean = (b.rock ?? 0)*(1 - clamp((rest.pts[i][1]-origin[1])/size[1], 0, 1))**2;
    for (const e of [-1, 1]) v.push(b.x + lean + (line[i][0]-origin[0] + c[0]*w*e)*k, y + (line[i][1]-origin[1] + c[1]*w*e)*k, (rest.pts[i][0]-origin[0] + a[0]*w*e)/size[0], (rest.pts[i][1]-origin[1] + a[1]*w*e)/size[1], 1);
  }
  S.tip = [b.x + (line[n][0]-origin[0])*k, y + (line[n][1]-origin[1])*k];
  mesh(1, parts.trunk, v, o);
}
function drawMouth(b, y, o) {                // opens from the top lip down, just under the trunk
  const m = parts.mouth, k = b.w/TRUNK.size[0], open = S.enter?.open ?? 0; if (!m || open < .01) return;
  const gape = open*(1 + (calm.matches ? 0 : Math.sin((S.time ?? 0)*1.7)*.025)), w = 318*k*(.82 + .18*open), h = 335*k*gape, x = b.x + 684*k - w/2, top = y + 540*k;
  draw(m, x, top, w, h, {...o, shade:o.shade*1.05, glow:.12});
  // blue light from somewhere deep inside
  glows([[x + w/2, top + h*.44 + S.bob, w*.55*open, 1.1*open*o.fade], [x + w/2, top + h*.40 + S.bob, w*.34*open, .30*open*o.fade]], [.10,.50,.70]);
}
function drawElephant(t, lit) {
  if (W === SEA) return drawOctopus(t, lit);
  const b = elephantBox(); if (!b) return;
  const flap = calm.matches ? 0 : Math.max(0, Math.sin(t*(S.found ? 2.6 : S.walk ? 1.9 : .8)))*(S.found ? .20 : S.walk ? .12 : .05), seen = S.seen*(1 - lit), o = {haze:b.v.haze*(1-lit)*(1 - seen*.55), fade:b.v.fade*(S.walk?.fade ?? 1), glow:seen*.34};
  const gait = calm.matches || !S.walk ? 0 : S.walk.stride, rock = Math.sin(gait)*26*b.v.p*(S.walk?.pace ?? 0), dim = mix(.35, 2.4, seen);
  b.y -= Math.abs(Math.sin(gait))*16*b.v.p*(S.walk?.pace ?? 0); b.rock = rock;
  const part = S.part, up = part*70, z = zoneNow; useZone(PLAIN);
  draw(b.pic, b.x, b.y - up, b.w, b.h, {...o, elephant:!b.pic.own, ears:flap, sway:rock, shade:mix(mix(.95,.70,seen),.84,lit), dim});
  if (S.enter) drawMouth(b, b.y - up, {...o, shade:.9, dim});
  if (!b.pic.own && parts.trunk) drawTrunk(b, b.y - up + S.bob + S.tilt.y*18, t, {...o, shade:mix(mix(.95,.70,seen),.84,lit), dim});
  useZone(z); drawCover(b, t, lit, o);
}
function drawCover(b, t, lit, o) {
  const part = S.part;
  if (S.cover < .01 || S.enter) return;
  // two plants stand in front of its hiding place, so it is never just sitting in the open
  for (const [k, side] of [[0,-1],[1,1]]) {
    const pic = deal(art.plant, 77 + k, S.finds*2 + k), s = b.h*.66/pic.h*Math.min(1, 1.5*pic.h/pic.w), w = pic.w*s, h = pic.h*s;
    draw(pic, b.fx + side*b.w*(.26 + part*.62) - w/2, ground(b.v.p) + 60*b.v.p - h + part*60, w, h, {...o, glow:0, haze:b.v.haze*(1-lit), fade:b.v.fade*S.cover, flip:side, sway:calm.matches ? 0 : Math.sin(t*.8 + k*2)*8*b.v.p});
  }
}
// The octopus: a painted head, and eight arms that are ribbons of paint, each curling to its own rhythm.
function drawOctopus(t, lit) {
  const b = elephantBox(); if (!b) return;
  const still = calm.matches, seen = S.seen*(1 - lit), w = S.walk, p = b.v.p, dir = w ? Math.sign(w.to - S.home.x) || 1 : 0, pace = w?.pace ?? 0, z = zoneNow, up = S.part*46;
  const jet = still || !w ? 0 : Math.sin(w.stride*1.6), o = {haze:b.v.haze*(1-lit)*(1 - seen*.55), fade:b.v.fade*(w?.fade ?? 1), glow:seen*.34, dim:mix(.35, 2.4, seen), shade:mix(mix(.95,.72,seen),.9,lit)};
  // it wears the colors around it until you find it, then cannot decide on one
  const hue = k => { const a = t*1.5 + k; return [.62 + .38*Math.sin(a), .42 + .30*Math.sin(a + 2.1), .62 + .38*Math.sin(a + 4.2)]; };
  const wild = S.found ? smooth(.4, 1.3, S.foundT)*(1 - smooth(6.5, 9, S.foundT)) : 0, skin = k => wild > .01 && !still ? [...hue(k), .55*wild] : [.24,.40,.42,.42*(1 - lit)*(1 - seen)];
  useZone(PLAIN);
  const cx = b.x + b.w*.5, cy = b.y - up + b.h*.86 + S.bob + S.tilt.y*18, L = b.w*1.22, N = 30, base = b.w*.115;
  const arm = k => {
    const f = (k - 3.5)/3.5, side = Math.sign(f), line = [[cx + f*b.w*.29, cy - b.h*.05 + (1 - f*f)*b.h*.05]], reach = S.found ? smooth(.2, 1.2, S.foundT) : 0;
    let a = Math.PI/2 - f*.95 - dir*0; a = mix(a, Math.PI/2 + dir*1.05 + -f*.35, pace*.75);
    for (let i = 0; i < N; i++) {
      const q = i/N, wave = still ? 0 : Math.sin(t*(1.5 + .13*k) - q*4.6 + k*1.9), h = a - side*q*q*(2.5 + reach*1.7)*(1 - pace*.8) + wave*(.18 + .75*q)*(1 - pace*.45) + jet*.12*side*q;
      line.push([line[i][0] + Math.cos(h)*L/N, line[i][1] + Math.sin(h)*L/N]);
    }
    const v = []; for (let i = 0; i <= N; i++) { const c = cross(line, i), q = i/N; for (const e of [-1, 1]) v.push(line[i][0] + c[0]*base*e, line[i][1] + c[1]*base*e, q, .5 + e*side*.5, 1); }
    mesh(1, parts.arm, v, {...o, tint:skin(k*.35)});
  };
  if (!b.pic.own && parts.arm) [3, 4, 2, 5, 1, 6, 0, 7].forEach(arm);
  const puff = 1 + (still ? 0 : Math.sin(t*1.5)*.018 + jet*.05*pace), hw = b.w*puff, hh = b.h/puff;
  draw(b.pic, cx - hw/2, b.y - up + b.h - hh, hw, hh, {...o, tint:skin(1.2), sway:-dir*70*p*pace});
  if (!b.pic.own && parts['octopus-eyes']) { const blink = still ? 1 : smooth(0, .07, Math.abs((t % 5.3) - 2)); draw(parts['octopus-eyes'], cx - hw/2, b.y - up + b.h - hh, hw, hh, {...o, haze:0, shade:1, glow:mix(.10, .5, Math.max(seen, lit)), dim:1, fade:o.fade*blink, sway:-dir*70*p*pace}); }
  S.tip = [cx, cy]; useZone(z); drawCover(b, t, lit, o);
}
// Plants move out of the way as you walk through them, and again when the elephant is found.
function clearing(cx, d, v, lit) {
  let dx = cx - vw/2; const open = smooth(1.08, 1.75, v.p), out = Math.sign(dx || 1);
  let x = out*open*vw*.55*Math.exp(-(dx*dx)/(vw*vw*.16)), y = open*60;
  lit = Math.max(S.part, S.chase*.42);       // they lean out of the way a little during a chase too
  if (lit > 0 && d < S.home.z - S.deep + .02) {
    dx = cx - across(S.home.x, 1/(S.home.z - S.deep));
    const part = lit*Math.exp(-(dx*dx)/(480*480)); x += Math.sign(dx || 1)*part*360; y += part*70;
  }
  return [x, y];
}
function animalAt(row, i) {              // which animal, if any, lives in this patch
  if (!art.animal?.length || hash(i, row*7 + 3, S.seed ^ 5) > TUNE.animals) return null;
  const key = row + ':' + i, x = (i + .15 + .7*hash(i, row*7 + 4, S.seed))*2400, z = row*ROW;
  if (S.gone.has(key) || (Math.abs(x - S.den.x) < 750 && Math.abs(z - S.den.z) < .8) || (Math.abs(x) < 900 && z < 1.6)) return null;
  const pic = deal(art.animal, 501, row*2 + i), known = W.animals[pic.name] ?? STRANGER, a = pic.own ? {...known, size:1} : known, d = z - S.deep, v = look(d);
  const s = a.size*v.p*Math.min(1, vw/800 + .1), w = pic.w*s, h = pic.h*s, flip = hash(i, row*7 + 5, S.seed) < .5 ? -1 : 1;
  const left = across(x, v.p) - w/2, top = a.hang ? -25 : ground(v.p) - a.lift*v.p - h + 25*v.p + (a.float && !calm.matches ? Math.sin((S.time ?? 0)*.8 + i*2 + row)*a.float*v.p : 0);
  return {key, pic, a, d, v, w, h, flip, x:left, y:top, cx:left + w/2, cy:top + h*(a.hang ? .55 : .4)};
}
function goTo(name) {                    // jungle.goTo('tiger') in the browser console walks you straight to one
  for (let row = Math.ceil((S.deep + 1)/ROW); row < S.deep/ROW + 200; row++) for (let i = -3; i < 4; i++) {
    if (animalAt(row, i)?.pic.name !== name) continue;
    S.deep = row*ROW - 1.02; const n = animalAt(row, i); S.cam += (n.cx - vw/2)*n.d; S.aim = {x:vw/2, y:n.cy}; return true;
  }
  return false;
}
function patches(d) { const half = (vw/2 + 500)*d; return [Math.floor((S.eye - half)/2400) - 1, Math.ceil((S.eye + half)/2400)]; }
function drawAnimals(row, d, t) {
  const z = zoneNow, own = mixZone(z, PLAIN, .65); useZone(own);
  const [from, to] = patches(d);
  for (let i = from; i <= to; i++) {
    const n = animalAt(row, i); if (!n) continue;
    const met = S.meet?.key === n.key ? S.meet : null, go = met ? smooth(2.1, 3.2, met.t) : 0;
    const hop = met && !calm.matches ? Math.sin(clamp(met.t/.45, 0, 1)*Math.PI)*22*n.v.p : 0;
    const k = mix(1, n.a.leave[2], go), w = n.w*k, h = n.h*k;
    const x = n.x + (n.w-w)/2 + n.a.leave[0]*n.flip*go*n.v.p, y = n.y + (n.h-h)*.6 + n.a.leave[1]*go*n.v.p - hop;
    const o = {flip:n.flip, haze:n.v.haze, blur:n.v.blur, shade:n.v.shade, fade:n.v.fade*(1 - smooth(.45, 1, go))*(met ? 1 - S.part : 1 - Math.max(S.chase, d < S.home.z - S.deep + .4 ? S.part : 0)), hang:n.a.hang,
      sway:calm.matches ? 0 : Math.sin(t*.9 + i)*(n.a.hang ? 14 : 5)*n.v.p};
    draw(n.pic, x, y, w, h, {...o, dim:.6, glow:met ? .09*smooth(0,.4,met.t) : 0});
    if (n.pic.eyes) {                    // eyes catch a little light even in the dark, and blink
      const phase = (t + hash(i, row, 9)*9) % 4.6, blink = calm.matches ? 1 : smooth(0, .07, Math.abs(phase - 2));
      draw(n.pic.eyes, x, y, w, h, {...o, haze:0, shade:1, glow:.55, fade:o.fade*blink*(met ? .3 : 1)*(1 - n.v.near)});
    }
  }
  useZone(z);
}
function drawRow(row, d, t, lit) {
  const v = look(d), {p} = v, sea = W === SEA, zone = zoneAt(row*ROW), base = {haze:v.haze, shade:v.shade, blur:v.blur, fade:v.fade, glow:(zone.bio ?? 0)*(1 - lit)};
  if (v.fade < .01) return;
  useZone(zone);
  const each = (kind, id, gap, fn) => {
    const list = art[kind]; if (!list?.length) return;
    const half = (vw/2 + 450*p + 250)*d, li = row*11 + id;
    for (let i = Math.floor((S.eye - half)/gap); i <= Math.ceil((S.eye + half)/gap); i++) {
      const q = k => hash(i, li*31 + k, S.seed); fn(deal(list, li, i), (i + (q(3)-.5)*.6)*gap, q, i);
    }
  };
  const windy = (at, q, w) => calm.matches ? 0 : Math.sin(t*(sea ? .55 : .7) + q(5)*6.3 + at*.002)*w*p*W.sway;
  each('trunk', 0, 1500, (pic, at, q) => {
    const tall = pic.h > 900, s = p*mix(1.42, 1.65, q(1))*(tall ? vh/1000 : .8), w = pic.w*s, h = pic.h*s, x = across(at, p), [mx] = clearing(x, d, v, lit);
    // a tree that crosses in front of the elephant thins out, so it never hides the thing you are chasing
    const gap = S.home.z - S.deep, over = d < gap && gap < 3.3 ? (x + mx*1.3 - across(S.home.x, 1/gap))/(w*.5 + 420/gap) : 9;
    const fade = v.fade*(1 - .85*Math.max(S.part, S.chase)*Math.exp(-(over**4)));
    draw(pic, x - w/2 + mx*1.3, tall ? ground(p) + 20*p - h : -30, w, h, {...base, fade, trim:true, flip:q(2) < .5 ? -1 : 1, hang:!tall, sway:windy(at, q, 3)});
  });
  if (sea && (row & 1)) each('canopy', 1, 2100, (pic, at, q) => {      // little jellyfish, pulsing along high up
    const beat = calm.matches ? 0 : Math.sin(t*1.5 + q(5)*6.3), s = p*mix(.4, .75, q(1)), w = pic.w*s*(1 + beat*.05), h = pic.h*s*(1 - beat*.05);
    draw(pic, across(at + (calm.matches ? 0 : Math.sin(t*.13 + q(6)*6.3)*160), p) - w/2, vh*mix(-.02, .30, q(4)) - beat*12*p, w, h, {...base, hang:true, sway:beat*10*p, glow:base.glow + .10});
  });
  if (!sea && (row & 1)) each('canopy', 1, 900, (pic, at, q) => {
    const s = Math.max(.5, p)*mix(.8, 1.15, q(1)), w = pic.w*s, h = pic.h*s;
    draw(pic, across(at, p) - w/2, -12 - q(4)*40 - (p-.5)*70, w, h, {...base, flip:q(2) < .5 ? -1 : 1, hang:true, sway:windy(at, q, 9)});
  });
  drawAnimals(row, d, t);
  each('plant', 2, 340, (pic, at, q) => {
    const s = p*mix(.8, 1.15, q(1)), w = pic.w*s, h = pic.h*s, [mx, my] = clearing(across(at, p), d, v, lit);
    const x = across(at, p) - w/2 + mx, y = ground(p) + mix(-75, 45, q(4))*p - h + my, flip = q(2) < .5 ? -1 : 1;
    const lx = S.light.x - (x + w/2), brush = calm.matches ? 0 : -Math.sign(lx)*Math.exp(-(lx*lx)/(230*230))*Math.min(1, Math.abs(lx)/60)*16*p;
    draw(pic, x, y, w, h, {...base, flip, sway:windy(at, q, 9) + brush});
    if (!art.splat?.length || v.near > .5) return;       // pink paint, thicker the closer you are
    const close = 1 - Math.hypot((at - S.nest.x)*.65, (row*ROW - S.nest.z)*1100)/TUNE.paintTrail;
    for (let k = 0; k < 4; k++) if (q(20+k) < close*1.2 - k*.18) {
      const sp = art.splat[Math.floor(q(30+k)*art.splat.length)], ss = p*mix(.35, .8, q(40+k))*(.6 + close*.5);
      draw(sp, x + w*mix(.2, .8, q(50+k)), y + h*mix(.12, .75, q(60+k)), sp.w*ss, sp.h*ss, {...base, flip, shade:1.15*v.shade, glow:sea ? .16 : .06, tint:W.tint, fade:v.fade*S.scent});
    }
  });
  each('floor', 3, 620, (pic, at, q) => {
    const s = p*mix(.8, .92, q(1)), w = pic.w*s, h = pic.h*s;
    draw(pic, across(at, p) - w/2, ground(p) - mix(60, 105, q(4))*p, w, h, {...base, flip:q(2) < .5 ? -1 : 1});
  });
}
// ---------- Things that move through the jungle ----------
function drawSnake(t) {
  if (W === SEA) return drawEel(t);
  const s = S.snake, d = s && s.z - S.deep; if (!s || !parts.snake || d < NEAR || d > FAR) return;
  const v = look(d), p = v.p, L = s.len*p, N = 46, still = calm.matches, out = smooth(5.6, 7, s.t);
  const drop = (still ? smooth(0, 1.2, s.t) : 1 - Math.exp(-4.6*s.t)*Math.cos(7.5*s.t))*(1 - out*1.15);
  const line = [[across(s.x, p), -45 - L*(1 - drop)]]; let head = 0;
  for (let i = 0; i < N; i++) {
    const q = i/N, a = Math.PI/2 + (still ? .22*Math.sin(q*7) : .30*Math.sin(q*7 - t*1.5)*(.35 + q) + .5*Math.exp(-2.4*s.t)*Math.sin(s.t*9)*q) - s.turn*1.75*smooth(.70, 1, q);
    line.push([line[i][0] + Math.cos(a)*L/N, line[i][1] + Math.sin(a)*L/N]); head = a;
  }
  const w = L*.066, verts = []; for (let i = 0; i <= N; i++) { const c = cross(line, i); for (const e of [-1, 1]) verts.push(line[i][0] + c[0]*w*e, line[i][1] + c[1]*w*e, i/N, .5 + e*.5, 1); }
  const [hx, hy] = line[N], o = {fade:v.fade, shade:v.shade, haze:v.haze, blur:v.blur}, z = zoneNow; useZone(mixZone(z, PLAIN, .7));
  s.head = [hx, hy];
  const flick = still ? .6 : Math.max(0, Math.sin(t*2.1))*Math.abs(Math.sin(t*19));   // the tongue
  if (flick > .05) { const f = (r, a) => [hx - Math.cos(head)*w*.3 + Math.cos(head + a)*r, hy - Math.sin(head)*w*.3 + Math.sin(head + a)*r], T = w*2.3*flick, n = [-Math.sin(head)*w*.07, Math.cos(head)*w*.07];
    for (const side of [-1, 1]) { const m = f(T*.62, 0), e = f(T, .26*side), b = f(0, 0); mesh(5, null, [[b,1],[b,-1],[m,1],[m,-1],[e,.3],[e,-.3]].flatMap(([q, k]) => [q[0] + n[0]*k, q[1] + n[1]*k, 0, 0, 1]), {...o, tint:[.95,.22,.32,1], glow:.25}); } }
  mesh(1, parts.snake, verts, {...o, glow:.10, dim:1.3}); if (parts['snake-eyes']) mesh(1, parts['snake-eyes'], verts, {...o, glow:.5});
  useZone(z);
}
function drawEel(t) {
  const s = S.snake, d = s && s.z - S.deep; if (!s || !parts.eel || d < NEAR || d > FAR) return;
  const v = look(d), p = v.p, L = 820*p, N = 40, half = vw/2 + L*.6, go = s.t/7, hx = vw/2 + s.dir*mix(-half + L*.4, half + L*.75, go), line = [];
  for (let i = 0; i <= N; i++) { const q = i/N, back = (1 - q)*L; line.push([hx - s.dir*back, ground(p) - s.h*p + S.bob + Math.sin((1 - q)*8 - (calm.matches ? 0 : t*4.2))*L*mix(.075, .018, q) - s.turn*40*q]); }
  const w = L*.062, verts = []; for (let i = 0; i <= N; i++) { const c = cross(line, i); for (const e of [-1, 1]) verts.push(line[i][0] + c[0]*w*e, line[i][1] + c[1]*w*e, i/N, .5 + e*s.dir*.5, 1); }
  s.head = line[N]; const o = {fade:v.fade, shade:v.shade, haze:v.haze, blur:v.blur}, z = zoneNow; useZone(mixZone(z, PLAIN, .6));
  mesh(1, parts.eel, verts, {...o, glow:.10, dim:1.3}); if (parts['eel-eyes']) mesh(1, parts['eel-eyes'], verts, {...o, glow:.5});
  useZone(z);
}
function drawFish(t) {
  const s = S.school, d = s.z - S.deep; if (d < .5 || d > FAR) return;
  const v = look(d), p = v.p, z = zoneNow; useZone(mixZone(z, PLAIN, .55));
  for (const f of s.fish) {
    const w = s.pic.w*f.s*p, h = s.pic.h*f.s*p, x = across(s.x + f.x + f.px, p), y = ground(p) - (s.h + f.y + f.py + (calm.matches ? 0 : Math.sin(t*2 + f.ph)*9))*p;
    draw(s.pic, x - w/2, y - h/2, w, h, {flip:s.dir > 0 ? -1 : 1, haze:v.haze, shade:v.shade, blur:v.blur, dim:1.5, glow:.05, fade:v.fade*smooth(0, 1, s.t)});
  }
  useZone(z);
}
function newSchool() {
  if (!art.fish?.length) return;
  const d = mix(1.15, 2.1, Math.random()), dir = Math.random() < .5 ? -1 : 1, half = vw*.5*d + 700, big = Math.random();
  S.school = {pic:art.fish[Math.floor(Math.random()*art.fish.length)], dir, z:S.deep + d, x:S.eye - dir*half, end:S.eye + dir*half, h:mix(330, 600, Math.random()), t:0, v:mix(230, 330, Math.random()),
    fish:Array.from({length:Math.round(mix(12, 30, big))}, (_, i) => ({x:(Math.random() + Math.random() - 1)*430, y:(Math.random() + Math.random() - 1)*170, s:mix(.24, .46, Math.random()), ph:i*1.7, px:0, py:0}))};
}
function drawBubbles(near) {
  const list = [];
  for (const q of S.bubbles) { const d = q.z - S.deep; if ((d < 1.15) !== near || d < .45) continue; const p = 1/d; list.push([across(q.x, p), ground(p) - q.h*p + S.bob, q.r*p, .55*smooth(.45,.7,d)*(1 - smooth(2.2,2.7,d))]); }
  glows(list, [.45,.80,.88], 8);
}
function drawShafts(amt) {
  if (amt < .01) return;
  const x0 = S.eye*.00012, wide = vw*.00055;
  gl.bindVertexArray(setup.mesh); gl.bindBuffer(gl.ARRAY_BUFFER, setup.meshBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,x0,0,1, vw,0,x0+wide,0,1, 0,vh,x0,1,1, vw,vh,x0+wide,1,1]), gl.DYNAMIC_DRAW);
  gl.uniform1i(U.mode, 9); gl.uniform1f(U.shade, vh); gl.uniform1f(U.fade, amt); gl.uniform3f(U.hue, .22, .62, .68); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.uniform1i(U.mode, 0); gl.bindVertexArray(setup.quad);
}
function drawThroat(t) {                     // covers the change from one world to the next
  const e = S.enter; if (!e) return;
  const b = e.stage === 'mouth' && elephantBox(), fade = e.stage === 'mouth' ? (b ? smooth(.34, .16, b.d) : 1) : 1; if (fade < .01) return;
  const k = e.k ?? 0, hole = k < 0 ? smooth(0, .5, -k)**2 : smooth(.28, 1, k)**2, swing = calm.matches ? 0 : 1 - Math.abs(k);
  gl.bindVertexArray(setup.mesh); gl.bindBuffer(gl.ARRAY_BUFFER, setup.meshBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,0,0,1, vw,0,1,0,1, 0,vh,0,1,1, vw,vh,1,1,1]), gl.DYNAMIC_DRAW);
  gl.uniform1i(U.mode, 7); gl.uniform1f(U.shade, vh*.62); gl.uniform1f(U.haze, hole); gl.uniform1f(U.fade, fade); gl.uniform1f(U.glow, e.ride ?? 0);
  gl.uniform4f(U.tint, vw/2 + swing*(Math.sin(t*.9)*60 + (S.light.x - vw/2)*.12), vh/2 + swing*(Math.cos(t*.7)*40 + (S.light.y - vh/2)*.10), 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.uniform1i(U.mode, 0); gl.bindVertexArray(setup.quad);
}
function drawTracks(from, to) {              // pink paint where it walked, between two distances
  const z = zoneNow; useZone(PLAIN);
  for (const q of S.path) {
    const d = q.z - S.deep; if (d < from || d >= to || d < .5 || !art.splat?.length) continue;
    const v = look(d), pic = art.splat[q.n%art.splat.length], s = v.p*q.s;
    draw(pic, across(q.x, v.p) - pic.w*s/2, ground(v.p) - q.h*v.p - pic.h*s/2, pic.w*s, pic.h*s, {flip:q.n&1 ? 1 : -1, tint:W.tint, glow:.42*q.a, shade:1.1, haze:v.haze*.4, fade:v.fade*q.a});
  }
  useZone(z);
}
function drawTrail(t) {
  const hue = zoneAt(S.deep).fly, n = S.trail.length; let run = [];
  const flush = () => {
    if (run.length > 3) {
      for (let k = 0; k < 2; k++) {           // round off the corners
        const c = [run[0]]; for (let i = 0; i < run.length-1; i++) for (const m of [.25, .75]) c.push(run[i].map((v, j) => mix(v, run[i+1][j], m)));
        c.push(run.at(-1)); run = c;
      }
      const v = []; run.forEach(([x, y, u, a, w], i) => { const c = cross(run, i); v.push(x + c[0]*w, y + c[1]*w, u, -1, a, x - c[0]*w, y - c[1]*w, u, 1, a); });
      mesh(4, null, v, {hue, fade:.34*(1 - S.lit)});
    }
    run = [];
  };
  S.trail.forEach((q, i) => {
    const d = q.z - S.deep; if (q.gap || d < .5) flush(); if (d < .5) return;
    const p = 1/d, age = q.age/TUNE.trailSeconds, a = Math.pow(1 - age, 1.6)*smooth(0, 8, n - 1 - i)*(.55 + .45*Math.sin(q.u*1.7)**2);
    run.push([across(q.x, p), ground(p) - q.h*p + S.bob, q.u, a, 13*p*(1 - age*.5)*(.65 + .5*Math.sin(q.u*2.3 + 1)**2)]);
  });
  flush();
}
function drawFlies(t, near) {
  const list = [], hue = zoneAt(S.deep).fly;
  for (const f of S.flies) { const d = f.z - S.deep; if ((d < 1.15) !== near || d < .45) continue; const p = 1/d, on = Math.pow(Math.max(0, Math.sin(t*f.rate + f.phase)), 1.5); list.push([across(f.x, p), ground(p) - f.h*p + S.bob, 26*p, (.12 + on)*smooth(.45,.7,d)*(1 - smooth(2.2,2.7,d))]); }
  glows(list, hue);
}
function drawMist(row, d, t) {
  const amt = TUNE.mist*smooth(FAR, 2.1, d)*smooth(.75, 1.1, d)*(1 - S.lit*.75); if (amt < .02) return;
  const p = 1/d, z = zoneAt(row*ROW), x0 = -vw/2/p/1500 + S.eye/1500 + row*.37, x1 = vw/2/p/1500 + S.eye/1500 + row*.37;
  useZone(z); gl.bindVertexArray(setup.mesh); gl.bindBuffer(gl.ARRAY_BUFFER, setup.meshBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0,0,x0,0,1, vw,0,x1,0,1, 0,vh,x0,.7/p,1, vw,vh,x1,.7/p,1]), gl.DYNAMIC_DRAW);
  gl.uniform1i(U.mode, 6); gl.uniform1f(U.shade, ground(p) + 40); gl.uniform1f(U.fade, amt*.8); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.uniform1i(U.mode, 0); gl.bindVertexArray(setup.quad);
}
function drawDrops() {                       // flung paint: some of it lands on the glass and runs
  useZone(PLAIN);
  for (const q of S.drops) {
    const pic = q.pic, w = pic.w*q.s, h = pic.h*q.s*(1 + q.run);
    draw(pic, q.x - w/2, q.y - h/2, w, h, {flip:q.flip, tint:q.tint, glow:.75, shade:1.05, fade:q.a});
  }
}
function flingPaint() {
  if (calm.matches || !art.splat?.length) return;
  const [x, y] = S.tip ?? [vw/2, vh*.4], colors = W.drops;
  for (let i = 0; i < 120; i++) {
    const a = -Math.PI/2 + (Math.random()-.5)*4.6, v = mix(350, 2100, Math.pow(Math.random(), .8));
    S.drops.push({x, y, vx:Math.cos(a)*v, vy:Math.sin(a)*v, s:mix(.12,.5,Math.random()**2), grow:mix(.1,.9,Math.random()), pic:art.splat[i%art.splat.length], tint:colors[i%5], flip:i&1 ? 1 : -1, t:0, stick:Math.random() < .4 ? mix(.25,.8,Math.random()) : 9, run:0, a:1});
  }
}
function drawBackdrop() {                // two far backdrops: as you walk one swells and melts into the next
  const list = art.back; if (!list?.length) return;
  const turn = Math.floor(S.deep/2.6), ph = S.deep/2.6 - turn;
  for (const [k, grow, fade] of [[turn+1, 1 + .0*ph, 1], [turn, 1 + .55*ph, 1 - smooth(.35, 1, ph)]]) {
    const step = 2000, half = (vw/2 + 1100)/.28;
    for (let i = Math.floor((S.eye - half)/step); i <= Math.ceil((S.eye + half)/step); i++) {
      const q = n => hash(i, k*31 + n, S.seed + 17), pic = deal(list, 900 + k, i), s = mix(1.05, 1.2, q(1))*vh/pic.h*grow, w = pic.w*s, h = pic.h*s;
      const x = ((i + (q(3)-.5)*.6)*step - S.eye)*.28*grow + vw/2;
      draw(pic, x - w/2, vh*.6 - h*.6, w, h, {flip:q(2) < .5 ? -1 : 1, shade:.62, haze:.30, fade});
    }
  }
}
function render(t) {
  gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(...W.clear, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  const lit = smooth(0, 1, S.lit), still = calm.matches; zoneNow = null;
  S.eye = S.cam + (still ? 0 : (S.light.x/vw - .5)*70 + S.tilt.x*150);   // lean with the light: a hint of depth even standing still
  S.bob = still ? 0 : W === SEA ? Math.sin(t*.55)*9 + Math.sin(S.deep*3)*8*Math.min(1, S.push) : Math.sin(S.deep*8)*7*Math.min(1, S.push);
  if (S.enter?.stage === 'mouth') { const b = elephantBox(); if (b) S.bob -= smooth(1.05, .3, b.d)*(b.y + b.h*.64 - vh*.5); }   // look into the mouth as you reach it
  gl.uniform1i(U.mode, 0); gl.uniform2f(U.view, vw, vh); gl.uniform2f(U.light, S.light.x, S.light.y); gl.uniform1f(U.time, still ? 0 : t);
  gl.uniform1f(U.radius, TUNE.lightRadius*Math.min(1, vw/900 + .15)*(1 - .16*Math.min(1, S.push)));
  gl.uniform3f(U.flood, S.burst?.[0] ?? vw/2, S.burst?.[1] ?? vh/2, S.lit > 0 ? 40 + 3400*S.lit*S.lit*(1.6 - .6*S.lit) : 0); gl.uniform1f(U.wet, S.wet);
  gl.uniform1f(U.relief, TUNE.brushRelief);
  W.wet.forEach((c, i) => gl.uniform3fv(U['wet' + 'ABC'[i]], c));
  useZone(zoneAt(S.deep + 2)); drawBackdrop();
  const sun = W === SEA ? (1 - zoneWeights(S.deep + 1)[2]*.75)*(1 - lit*.4) : 0; drawShafts(sun*.8);
  const moon = W === SEA ? 0 : zoneWeights(S.deep + 2.5)[1]*(1 - lit);
  if (moon > .01) glows([[vw*.70 - S.eye*.02 % 200, vh*.17, 430, moon*.30], [vw*.70 - S.eye*.02 % 200, vh*.17, 120, moon*1.1]], [.55,.78,1]);
  // everything between the rows is slotted in at its own distance
  const extra = [[S.home.z - S.deep, () => drawElephant(t, lit)], [1.16, () => { drawTrail(t); drawFlies(t, false); }], [-1, () => drawFlies(t, true)]];
  if (S.snake) extra.push([S.snake.z - S.deep, () => drawSnake(t)]);
  if (W === SEA) { extra.push([1.17, () => { drawBubbles(false); drawShafts(sun*.35); }], [-1, () => drawBubbles(true)]); if (S.school) extra.push([S.school.z - S.deep, () => drawFish(t)]); }
  extra.sort((a, b) => b[0] - a[0]);
  for (let row = Math.floor((S.deep + FAR)/ROW); row*ROW > S.deep + NEAR; row--) {
    const d = row*ROW - S.deep;
    while (extra.length && extra[0][0] > d) extra.shift()[1]();
    if (row % (quality < .9 ? 4 : 2) === 0) drawMist(row, d, t);
    drawRow(row, d, t, lit);
    if (S.path.length) drawTracks(d - ROW, d);          // on top of the plants it brushed against
  }
  extra.forEach(e => e[1]());
  drawDrops(); drawThroat(t);
}

// ---------- Moving about ----------
const mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
const how = () => (mouse ? 'Press and hold, or hold the space bar, to go deeper. Move to either side, or use the arrow keys, to wander. ' : 'Press and hold to go deeper. Drag to wander, tap to point your light. ') + W.clue;
$('how').textContent = how();
const place = e => ({x:e.clientX*unit, y:e.clientY*unit});
canvas.addEventListener('pointermove', e => {
  if (!S.touched && !S.drag && !e.movementX && !e.movementY) return;   // a resting cursor is not a move
  const p = place(e); S.touched = true;
  if (S.drag?.id === e.pointerId && !S.pushing) {
    const now = performance.now(), dx = p.x - S.drag.x;
    S.cam -= dx; S.travelled += Math.abs(dx); S.drag.moved += Math.hypot(dx, p.y - S.drag.y);
    S.vel = mix(S.vel, -dx/Math.max(.008, (now - S.drag.t)/1000), .4);
    Object.assign(S.drag, {x:p.x, y:p.y, t:now});
  }
  if (e.pointerType === 'mouse') { S.pointer = p; S.aim = p; }
  else if (S.pushing) S.aim = {x:p.x, y:Math.max(vh*.12, p.y - 110)};   // steer with your finger, light just above it
  else if (S.drag?.moved > 12) S.aim = {x:clamp(vw/2 + clamp(S.vel,-900,900)*.12, vw*.2, vw*.8), y:clamp(p.y - 120, vh*.2, vh*.85)};  // light leads the way, clear of the finger
});
let hold = 0;
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('pointerdown', e => { if (e.button) return; canvas.setPointerCapture(e.pointerId); const p = place(e); S.touched = true; S.vel = 0; S.drag = {id:e.pointerId, ...p, t:performance.now(), moved:0, type:e.pointerType};
  clearTimeout(hold); hold = setTimeout(() => { if (S.drag && S.drag.moved < 10 && (!S.found || S.enter)) { S.pushing = true; if (S.drag.type !== 'mouse') S.aim = {x:S.drag.x, y:Math.max(vh*.12, S.drag.y - 110)}; } }, TUNE.holdDelay);
});
const release = e => {
  if (S.drag?.id !== e.pointerId) return;
  clearTimeout(hold);
  if (S.pushing) { S.pushing = false; S.vel = 0; S.drag = null; return; }
  if (S.drag.moved < 12) {
    S.aim = place(e);
    const b = elephantBox();               // a tap anywhere on a spotted elephant points the light right at it
    if (b && S.spotted && !S.found && S.aim.x > b.x && S.aim.x < b.x + b.w && S.aim.y > b.y && S.aim.y < b.y + b.h) S.aim = {x:b.fx, y:b.fy};
  }
  if (performance.now() - S.drag.t > 90) S.vel = 0;
  S.drag = null;
};
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
canvas.addEventListener('pointerleave', () => S.pointer = null);
canvas.addEventListener('wheel', e => { e.preventDefault(); S.touched = true; const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY)*(e.deltaMode ? 30 : 1); S.vel = clamp(S.vel + d*7, -2600, 2600); }, {passive:false});
addEventListener('keydown', e => { if (book.isOpen) return; if (e.code === 'Space' && (e.target === canvas || e.target === document.body)) { e.preventDefault(); S.touched = true; S.pushing = !S.found || !!S.enter; return; } if (!/^Arrow/.test(e.key)) return; e.preventDefault(); S.keys.add(e.key); S.touched = true; S.pointer = null; });
addEventListener('keyup', e => { if (e.code === 'Space' && !S.drag) S.pushing = false; S.keys.delete(e.key); });
addEventListener('blur', () => { S.keys.clear(); S.pointer = null; S.pushing = false; S.drag = null; });
// ---------- From one world to the other ----------
let seaArt = null;
function loadSea() {                         // the ocean is only fetched once someone finds the elephant
  return seaArt ??= fetchArt('sea/').then(list => { sortArt(list, SEA.art); SEA.art.splat = JUNGLE.art.splat; }).catch(err => { seaArt = null; throw err; });
}
function travel(to) {                        // swap worlds; the throat hides the join
  W.at = {cam:S.cam, deep:S.deep}; W = to; art = to.art; PLAIN = {...to.zones[0], ...(to === SEA ? {m:ZONES[0].m, amb:[.9,1.5,1.9]} : {})}; zoneNow = null;
  if (to === SEA) book.dive();
  const at = to === JUNGLE && to.at || {cam:0, deep:0};
  Object.assign(S, {cam:at.cam, eye:at.cam, deep:at.deep, vel:0, push:0, pushing:false, found:false, leaving:false, foundT:0, lit:0, part:0, wet:0, burst:null, blown:false, meet:null, spot:null, snake:null, snakeIn:mix(14, 24, Math.random()), school:null, schoolIn:3.5,
    walk:null, spotted:false, chase:0, sightIn:TUNE.firstSight, gone:new Set(), trail:[], flies:[], bubbles:[], drops:[], travelled:0, dwell:0, tip:null, drag:null});
  S.met.clear(); hide();
  $('title').textContent = to.title; $('how').textContent = how(); $('prize').textContent = to.prize; $('on').textContent = to.on; $('intro').classList.add('off'); $('found').classList.add('off'); $('note').hidden = true;
  canvas.setAttribute('aria-label', (to === SEA ? 'A deep ocean. Hold the space bar to swim deeper' : 'A dark jungle. Hold the space bar to walk deeper') + ', use the left and right arrow keys to wander, and up and down to raise or lower the light.');
}
$('on').addEventListener('click', async () => {
  $('on').disabled = true;
  try {
    if (W === JUNGLE) {
      if (!SEA.art.elephant) { say('Open wide...'); await loadSea(); }
      if (!S.found || S.enter) return;
      S.enter = {stage:'mouth', open:0, t:0, ride:0}; S.pushing = false; sound?.gape(); say(mouse ? 'Hold, and steer into its mouth.' : 'Press and hold to walk into its mouth.');
    } else { S.enter = {stage:'throat', k:-.5, ride:0, to:JUNGLE}; sound?.gulp(); }
    $('found').classList.add('off'); canvas.focus({preventScroll:true});
  } catch { say('The ocean could not load. Try again in a moment.'); }
  finally { $('on').disabled = false; }
});
function enter(dt) {
  const e = S.enter, still = calm.matches;
  if (e.stage === 'mouth') {
    e.t += dt; e.open = smooth(.1, 1.5, e.t); S.drops = []; S.wet = Math.max(0, S.wet - dt*2);
    const d = S.home.z - S.deep, near = smooth(1.1, .35, d), mid = S.home.x + 46*Math.min(1, vw/800);
    if (!S.pushing) S.aim = S.pointer ?? S.aim; else e.nagged = true;
    S.cam += (S.aim.x - vw/2)*.9*S.push*d*dt + (mid - S.cam)*(1 - Math.exp(-dt*(S.push*(.5 + near*5) + (S.pushing ? 0 : .8))));     // you steer, and the last step is always in
    S.deep += Math.max(.1, d*.95)*S.push*Math.max(0, e.open - .3)*1.4*dt; e.ride += dt*S.push*.8;
    if (!e.nagged && e.t > 7) { e.nagged = true; say(mouse ? 'Hold the mouse button to walk in.' : 'Press and hold to walk in.'); }
    if (S.home.z - S.deep < .15) { const held = S.pushing, drag = S.drag; travel(SEA); S.pushing = held; S.drag = drag; S.enter = {stage:'throat', k:0, ride:e.ride}; sound?.gulp(); }
    return;
  }
  const was = e.k; e.k += dt*(still ? .9 : e.k < 0 ? .5 : .24 + S.push*.16); e.ride += dt*(still ? 0 : 1.1 + S.push);
  if (was < 0 && e.k >= 0) { e.k = 0; if (e.to) travel(e.to); }
  if (e.k > .5 && !e.splash) { e.splash = true; S.travelled = 0; $('intro').classList.remove('off'); if (W === SEA) sound?.splash(); }
  if (e.k >= 1) S.enter = null;
}
$('again').addEventListener('click', () => { S.found = false; S.leaving = true; S.met.clear(); $('found').classList.add('off'); canvas.focus({preventScroll:true}); });

// Holding draws you toward an elephant you have spotted, so it can never stop you half off the edge of the screen.
// Steer clearly the other way and you walk on past it.
function approach(dt) {
  const gap = S.home.z - S.deep, off = S.home.x - S.eye, inView = S.spotted && !S.leaving && !S.meet && gap > NEAR && gap < 3.3 && Math.abs(off)/gap < vw*.75;
  if (inView && S.pushing) {
    const turn = (S.aim.x - vw/2)*Math.sign(off), away = turn < 0 && Math.abs(off)/gap > vw*.08 ? smooth(vw*.12, vw*.3, -turn) : 0;
    S.cam += off*(1 - Math.exp(-dt*TUNE.comeCloser*mix(.35, 1, smooth(2.8, 1.3, gap))*(1 + S.held)*(1 - away)));
  }
  if (inView && !S.walk && gap < 1.95 && Math.abs(off)/gap < vw*.6) {
    S.waited += dt;
    if (S.waited > 3) { S.waited = -9; say(mouse ? 'It’s right there. Point your light at it.' : 'It’s right there. Tap it.'); }
  } else S.waited = Math.min(S.waited + dt, 0);
}

function step(dt, t) {
  if (!S.touched) {                                      // before anyone touches it, the light looks around by itself
    S.aim = calm.matches ? {x:vw*.5, y:vh*.45} : {x:vw*(.5 + .24*Math.sin(t*.45)), y:vh*(.48 + .14*Math.sin(t*.7))};
  }
  let want = 0;
  S.time = t; S.foundT = S.found ? S.foundT + dt : 0;
  if (S.enter) enter(dt);
  if (S.enter?.stage === 'mouth') S.vel = 0;
  else if (S.found) {
    const e = 1 - Math.exp(-dt*2.2); S.cam += (S.home.x - S.cam)*e; S.deep += (S.home.z - (W === SEA ? 1.2 : 1.12) - S.deep)*e; S.vel = 0;
    const b = elephantBox(); if (b) S.aim = {x:b.fx, y:b.fy};
    if (S.foundT > .95 && !S.blown) { S.blown = true; if (W === SEA) sound?.splash(); else { sound?.trumpet(); loadSea().catch(() => {}); } }
    if (S.foundT > 1.2 && !S.burst) { S.burst = S.tip ?? [vw/2, vh*.4]; S.wet = 1; flingPaint(); sound?.burst(); }
  } else {
    const k = (S.keys.has('ArrowRight') ? 1 : 0) - (S.keys.has('ArrowLeft') ? 1 : 0), ky = (S.keys.has('ArrowDown') ? 1 : 0) - (S.keys.has('ArrowUp') ? 1 : 0);
    if (k) { want = k; S.aim = {x:mix(S.aim.x, vw*(.5 + k*.16), 1 - Math.exp(-dt*3)), y:S.aim.y}; }
    if (ky) S.aim = {x:S.aim.x, y:clamp(S.aim.y + ky*dt*600, vh*.1, vh*.92)};
    if (S.pointer && !S.drag && !S.pushing && !S.leaving && !S.meet) { const u = S.pointer.x/vw*2 - 1; want = Math.sign(u)*smooth(.45, .98, Math.abs(u)); }
    if (want) S.vel += (want*TUNE.walkSpeed - S.vel)*(1 - Math.exp(-dt*3)); else if (!S.drag) S.vel *= Math.exp(-dt*2.6);
    if (!S.drag) { S.cam += S.vel*dt; S.travelled += Math.abs(S.vel*dt); }
    if (S.pushing) S.cam += (S.aim.x - vw/2)*1.1*Math.max(S.push, S.held*TUNE.pushSpeed)*dt;     // you walk toward your light
    approach(dt);
    if (!S.pushing && !S.leaving && S.push < .12) {                  // come to rest with a row of plants just ahead
      const gap = ((S.deep + 1.02)/ROW) % 1; S.deep += (gap < .5 ? -gap : 1 - gap)*ROW*(1 - Math.exp(-dt*1.6));
    }
    if (!S.leaving) {
      const dx = S.home.x - S.cam, dz = S.home.z - S.deep;
      // the jungle is endless, but the elephant never ends up hopelessly behind you
      if (Math.abs(dx) > TUNE.hideAside[1] + 2000 || dz < .55) { hide(-Math.sign(dx) || 1, true); S.sightIn = Math.min(S.sightIn, S.spotted ? 1.5 : 6); }
    }
  }
  // you stop in front of the elephant instead of walking through it
  const gap = S.home.z - S.deep, blocked = S.spotted && Math.abs(S.home.x - S.eye)/gap < vw*.55 ? smooth(.95, 1.35, gap) : 1;
  S.held += ((S.pushing && !S.found && !S.meet ? 1 - blocked : 0) - S.held)*(1 - Math.exp(-dt*6));     // stopped by the elephant, but still able to step sideways
  S.push += ((S.pushing && (!S.found || S.enter?.stage === 'mouth') && !S.meet ? TUNE.pushSpeed*(S.enter?.stage === 'mouth' ? 1 : blocked) : 0) - S.push)*(1 - Math.exp(-dt*(S.pushing ? 3.2 : 4)));
  if (!S.found) { S.deep += S.push*dt; S.travelled += S.push*dt*600; }
  const ease = 1 - Math.exp(-dt*(S.touched ? 11 : 3));
  S.light.x += (S.aim.x - S.light.x)*ease; S.light.y += (S.aim.y - S.light.y)*ease;
  S.lit = clamp(S.lit + (S.found ? (S.burst ? dt/2.3 : 0) : -dt/1.1), 0, 1);
  S.part = clamp(S.part + (S.found ? dt/1.1 : -dt/1.1), 0, 1); if (S.found && S.foundT > 3.2) S.wet = Math.max(0, S.wet - dt/2); if (!S.found) S.wet = 0;
  if (!S.found && S.lit === 0) { S.burst = null; S.blown = false; }
  life(dt, t);
  if (S.leaving && S.lit < .03) { S.leaving = false; hide(); }
  if (S.enter) return;
  const b = elephantBox();
  if (b && b.d < (S.walk ? 1.4 : 1.95) && !S.found && !S.leaving && !S.meet) {
    const on = S.touched && Math.hypot(S.light.x - b.fx, (S.light.y - b.fy)*.8) < b.w*.36 && Math.abs(S.vel) < 1100
      || S.pushing && S.spotted && b.d < 1.3 && Math.abs(b.fx - vw/2) < b.w*.22;      // or you have walked right up to it
    S.dwell = on ? S.dwell + dt : 0;
    if (S.dwell > TUNE.dwell) { S.found = true; S.pushing = false; S.dwell = 0; const m = [...S.met]; $('met').textContent = m.length ? `Along the way you met ${m.length > 1 ? m.slice(0,-1).join(', ') + ' and ' : ''}${m.at(-1)}.` : ''; $('note').hidden = true; S.drag = null; S.finds++; const world = W.name; book.add(world === 'sea' ? 'octopus' : 'elephant'); $('intro').classList.add('off'); S.sightIn = TUNE.firstSight; S.spotted = false; setTimeout(() => { if (S.found) { book.fill(world); $('found').classList.remove('off'); } }, calm.matches ? 2600 : 4300); }
  }
  // false finds
  if (S.meet) {
    S.meet.t += dt;
    if (S.meet.t > 3.2 || S.found) { S.gone.add(S.meet.key); S.meet = null; }
  } else if (!S.found && !S.leaving && S.touched && S.chase < .2) {   // the other animals keep out of the way of a chase
    let seen = null;
    for (let row = Math.floor((S.deep + 1.75)/ROW); row*ROW > S.deep + .75; row--) {
      const [from, to] = patches(row*ROW - S.deep);
      for (let i = from; i <= to; i++) { const n = animalAt(row, i); if (n && Math.hypot(S.light.x - n.cx, S.light.y - n.cy) < Math.max(n.w, n.h)*.33) seen = n; }
    }
    S.spot = seen && S.spot?.key === seen.key ? {key:seen.key, t:S.spot.t + dt} : seen ? {key:seen.key, t:0} : null;
    if (S.spot?.t > TUNE.dwell*.8 && Math.abs(S.vel) < 1100) {
      S.meet = {key:seen.key, t:0}; S.spot = null; sound?.animal(seen.pic.name, (seen.cx/vw - .5)*2); S.vel *= .2; say(seen.a.line);
      book.add(seen.pic.name);
      S.met.add(seen.pic.name ? (seen.pic.name === 'frog' ? 'a tree frog' : seen.a.met ?? 'a ' + seen.pic.name) : 'a stranger');
    }
  }
  if (S.travelled > 420 || S.meet) $('intro').classList.add('off');
}
// Everything that lives in the jungle whether or not you are looking at it.
function life(dt, t) {
  const calmly = calm.matches, speed = Math.hypot(S.light.x - (S.was?.x ?? S.light.x), S.light.y - (S.was?.y ?? S.light.y))/Math.max(dt, .001);
  S.was = {...S.light}; S.fast = mix(S.fast, speed, 1 - Math.exp(-dt*6));
  S.tilt.x += (S.tiltAim.x - S.tilt.x)*(1 - Math.exp(-dt*5)); S.tilt.y += (S.tiltAim.y - S.tilt.y)*(1 - Math.exp(-dt*5));
  // glowing paint where the light has been
  for (const q of S.trail) q.age += dt;
  while (S.trail.length && S.trail[0].age > TUNE.trailSeconds) S.trail.shift();
  if (S.touched && !S.found) {
    const p = .8, x = (S.light.x - vw/2)/p + S.eye, h = (ground(p) - S.light.y)/p, z = S.deep + 1/p, l = S.trail.at(-1), far = l ? Math.hypot(x - l.x, h - l.h, (z - l.z)*500) : 1e9;
    if (far > 26) { S.trail.push({x, h, z, age:0, u:(l?.u ?? 0) + Math.min(far, 200)/170, gap:far > 420}); if (S.trail.length > 220) S.trail.shift(); }
  }
  // fireflies drift to a still light and scatter from a fast one
  const count = quality < .9 ? TUNE.fireflies >> 1 : TUNE.fireflies; S.flies.length = Math.min(S.flies.length, count);
  while (S.flies.length < count) S.flies.push({x:S.cam + (Math.random()-.5)*4200, h:mix(20, 520, Math.random()), z:S.deep + mix(.6, 2.6, Math.random()), vx:0, vh:0, rate:mix(.7, 1.9, Math.random()), phase:Math.random()*6.3});
  for (const f of S.flies) {
    let d = f.z - S.deep; if (d < .5) { f.z += 2.1; d += 2.1; f.x = S.cam + (Math.random()-.5)*4200; }
    const half = vw*.62*d; if (f.x - S.cam > half) f.x -= half*2; else if (S.cam - f.x > half) f.x += half*2;
    if (calmly) continue;
    const dx = (S.light.x - vw/2)*d + S.eye - f.x, dh = (ground(1/d) - S.light.y)*d - f.h, r = Math.hypot(dx, dh) || 1;
    const pull = S.fast > 1500 && r < 520 ? -2600*(1 - r/520) : S.fast < 500 && r < 700 && r > 90 ? 95 : 0;
    f.vx += (dx/r*pull + Math.sin(t*1.3*f.rate + f.phase*3)*130)*dt; f.vh += (dh/r*pull + Math.cos(t*1.7*f.rate + f.phase*5)*110 + (f.h < 10 ? 200 : f.h > 640 ? -200 : 0))*dt;
    const drag = Math.exp(-dt*1.5); f.vx *= drag; f.vh *= drag; f.x += f.vx*dt; f.h += f.vh*dt;
  }
  // flung paint
  for (const q of S.drops) {
    q.t += dt;
    if (q.t < q.stick) { const k = Math.exp(-dt*.9); q.vx *= k; q.vy = q.vy*k + 1500*dt; q.x += q.vx*dt; q.y += q.vy*dt; q.s += q.grow*dt*.5; }
    else { q.y += 26*dt*q.s*2; q.run += dt*.16; if (Math.hypot(q.x - vw/2, q.y - vh*.45) < 330) q.a -= dt*2; }
    q.a = Math.min(q.a, 1 - smooth(3.2, 5, q.t));
  }
  S.drops = S.found ? S.drops.filter(q => q.a > 0 && q.y < vh + 200) : [];
  const roaming = S.touched && !S.found && !S.leaving && !S.meet && !S.enter;
  if (W === SEA) {
    while (S.bubbles.length < TUNE.bubbles) S.bubbles.push({x:S.cam + (Math.random()-.5)*4200, h:Math.random()*1100, z:S.deep + mix(.6, 2.6, Math.random()), r:mix(5, 19, Math.random()**2), v:mix(70, 170, Math.random()), ph:Math.random()*6.3});
    for (const q of S.bubbles) {
      if (q.z - S.deep < .5) { q.z += 2.1; q.x = S.cam + (Math.random()-.5)*4200; }
      const half = vw*.62*(q.z - S.deep); if (q.x - S.cam > half) q.x -= half*2; else if (S.cam - q.x > half) q.x += half*2;
      if (!calmly) { q.h += q.v*dt; q.x += Math.sin(t*2 + q.ph)*22*dt; } if (q.h > 1150*Math.max(1, q.z - S.deep)) q.h = -40;
    }
    const s = S.school;
    if (s) {
      s.t += dt; s.x += s.dir*s.v*dt; const d = s.z - S.deep, lx = (S.light.x - vw/2)*d + S.eye, lh = (ground(1/d) - S.light.y)*d;
      for (const f of s.fish) { const dx = s.x + f.x + f.px - lx, dh = s.h + f.y + f.py - lh, q = Math.hypot(dx, dh) || 1, push = q < 260 ? (1 - q/260)*900*dt : 0, back = Math.exp(-dt*1.3); f.px = (f.px + dx/q*push)*back; f.py = (f.py + dh/q*push)*back; }   // they part around your light
      if ((s.x - s.end)*s.dir > 500 || d < .5) S.school = null;
    } else if (!S.found && (S.schoolIn -= dt) < 0) { S.schoolIn = mix(...TUNE.fishEvery, Math.random()); newSchool(); }
  }
  // the snake
  if (S.snake) {
    const s = S.snake, was = s.t; s.t += dt; s.turn += (clamp((S.light.x - (s.head?.[0] ?? vw/2))/260, -1, 1) - s.turn)*(1 - Math.exp(-dt*3));
    if (was < .4 && s.t >= .4 && !S.found) { say(W.ribbon); S.met.add(W.ribbonMet); book.add(W === SEA ? 'eel' : 'snake'); sound?.animal(W === SEA ? 'eel' : 'snake', s.head ? (s.head[0]/vw - .5)*2 : 0); }
    if (s.t > 7 || s.z - S.deep < NEAR) S.snake = null;
  } else if (roaming && S.chase === 0 && (S.snakeIn -= dt) < 0) dropSnake();
  stroll(dt, roaming);
  // and you can hear where it is
  if (sound) {
    const dx = S.home.x - S.cam, dz = S.home.z - S.deep, near = clamp(1 - Math.hypot(dx/1100, dz)/9, 0, 1);
    sound.update({walk:S.found ? 0 : clamp(S.push + Math.abs(S.vel)/1100, 0, 1), zones:zoneWeights(S.deep), lit:S.lit, sea:W === SEA});
    if (roaming && (S.rumbleIn -= dt) < 0) { S.rumbleIn = mix(9, 3.8, near); (W === SEA ? sound.song : sound.rumble)(dx/1100, dz, near); }
  }
}
// The elephant itself walks through your view, trailing pink paint, then stops a little way ahead.
// It is always the real one: follow the paint or just head for it and you will catch it.
function stroll(dt, roaming) {
  const w = S.walk, d = S.home.z - S.deep;
  S.cover = clamp(S.cover + (w ? -dt*2 : dt*.8), 0, 1);
  S.seen = clamp(S.seen + (w ? dt*2 : S.spotted ? (.42 - S.seen)*dt : -dt), 0, 1);   // stays faintly visible once you have spotted it
  for (const q of S.path) q.a = Math.min(1, q.a + dt*2.5);
  const inView = S.spotted && !S.leaving && d > NEAR && d < 3.3 && Math.abs(S.home.x - S.eye)/d < vw*.62;
  S.chase = clamp(S.chase + (inView && !S.found ? dt*1.6 : -dt), 0, 1);
  if (S.found) { S.walk = null; return; }
  if (w) {
    w.t += dt; w.fade = smooth(0, .9, w.t);
    const left = w.to - S.home.x, pace = smooth(0, 260, Math.abs(left))*.8 + .2; w.pace = pace*w.fade;
    const go = Math.min(Math.abs(left), w.speed*pace*dt); S.home.x += Math.sign(left)*go; S.home.z += (TUNE.strollSpeed[0]*pace + TUNE.strollSpeed[1]*S.push)*dt; w.stride += dt*3.6*pace;
    w.since += go; if (w.since > 95) { w.since = 0; const n = S.path.length; S.path.push({x:S.home.x + (Math.random()-.5)*110, z:S.home.z - .03, h:mix(15, 190, Math.random()**1.5), s:mix(.6, 1.35, Math.random()), n, a:0}); }
    // the paint on the leaves fades from its old hiding place and gathers around the new one
    if (w.t < 1) S.scent = 1 - w.t; else { S.nest = {x:w.to, z:S.home.z}; S.scent = Math.min(1, S.scent + dt); }
    if (Math.abs(left) < 6) { S.walk = null; S.scent = 1; S.sightIn = mix(...TUNE.sightEvery, Math.random()); }
    return;
  }
  if (!roaming || (S.sightIn -= dt) > 0) return;
  if (d < 2.6 && Math.abs(S.home.x - S.eye)/d < vw*.5) { S.sightIn = 5; return; }     // already in view: leave it be
  const from = S.pushing ? 2.15 : 1.95, dir = Math.sign(S.home.x - S.eye) || 1;
  S.home = {x:S.eye - dir*vw*.46*from, z:S.deep + from}; S.path = []; S.misses = 0;
  const to = S.eye + dir*vw*mix(.10, .26, Math.random())*from;
  S.walk = {t:0, to, speed:Math.abs(to - S.home.x)/6.5, stride:0, since:0, fade:0, pace:0};
  if (!S.spotted) say(W.spot + (mouse ? ' Hold to follow it.' : ' Press and hold to follow it.'));
  S.spotted = true; if (W === SEA) sound?.splash(.35); else sound?.steps(dir);
}
window.jungle.sight = () => { S.sightIn = 0; };
function dropSnake() {
  S.snakeIn = mix(...TUNE.snakeEvery, Math.random());
  const d = S.pushing ? 1.7 : .97, side = S.light.x > vw/2 ? -1 : 1, sx = clamp(S.light.x + side*vw*mix(.10, .20, Math.random()), vw*.16, vw*.84);
  S.snake = {x:(sx - vw/2)*d + S.eye, z:S.deep + d, len:vh*.60*Math.min(d, 1.2), t:0, turn:0, dir:side, h:mix(260, 520, Math.random())};
  if (W === SEA) S.snake.z = S.deep + (S.pushing ? 2.4 : 1.25);
}
window.jungle.dropSnake = dropSnake;

// ---------- Sound, all made in the browser ----------
function makeSound(ctx) {
  const out = ctx.createGain(), squash = ctx.createDynamicsCompressor(), now = () => ctx.currentTime, R = (a, b) => a + (b-a)*Math.random();
  squash.threshold.value = -16; squash.ratio.value = 5; out.gain.value = .85; out.connect(squash); squash.connect(ctx.destination);
  const buffer = (sec, fn, ch = 1) => { const b = ctx.createBuffer(ch, Math.ceil(sec*ctx.sampleRate), ctx.sampleRate); for (let c = 0; c < ch; c++) fn(b.getChannelData(c), ctx.sampleRate, c); return b; };
  const white = buffer(3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random()*2-1; });
  const brown = buffer(6, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random()*2-1)*.03)*.996; d[i] = v*3; } for (let i = 0, n = 8000; i < n; i++) d[i] = d[i]*i/n + d[d.length-n+i]*(1-i/n); });
  const wet = ctx.createConvolver(); wet.buffer = buffer(2.6, (d, sr) => { let lp = 0; for (let i = 0; i < d.length; i++) { const k = i/d.length; lp += ((Math.random()*2-1) - lp)*mix(.5, .06, k); d[i] = lp*Math.pow(1-k, 2.6); } }, 2);
  const room = ctx.createGain(); room.gain.value = .5; wet.connect(room); room.connect(out);
  const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filter = (type, f, q = .7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const chain = (...n) => { n.reduce((a, b) => (a.connect(b), b)); return n[0]; };
  const pan = x => { const p = ctx.createStereoPanner(); p.pan.value = clamp(x, -1, 1); return p; };
  const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random()*buf.duration); return s; };
  const osc = (type, f, t, len) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + len); return o; };
  const puff = (t, len) => { const s = ctx.createBufferSource(); s.buffer = white; s.loop = true; s.start(t, Math.random()*2); s.stop(t + len); return s; };
  const env = (g, t, pts) => { g.gain.setValueAtTime(0.0001, t); for (const [dt, v] of pts) g.gain.linearRampToValueAtTime(Math.max(v, .0001), t + dt); return g; };
  // the night itself
  const air = gain(.055), murk = filter('lowpass', 480); chain(loop(brown), murk, air, out);
  const crickets = gain(.055);
  const song = buffer(5, (d, sr) => { for (let c = 0; c < 5; c++) { const at = c*1.0 + R(0,.25), f = R(4300, 4550); for (let k = 0; k < 5; k++) { const s0 = Math.floor((at + k*.042)*sr), n = Math.floor(.027*sr); for (let i = 0; i < n && s0+i < d.length; i++) d[s0+i] += Math.sin(2*Math.PI*f*i/sr)*Math.sin(Math.PI*i/n)*.6; } } });
  [[1,-.7,.5],[1.13,.65,.4],[.89,.1,.28]].forEach(([rate, x, v]) => chain(loop(song, rate), gain(v), pan(x), crickets)); crickets.connect(out); crickets.connect(wet);
  const pads = [null, [110,164.8,246.9], [138.6,207.7,311.1,415.3]].map(notes => { const g = gain(0); if (notes) { const f = filter('lowpass', 900); notes.forEach((n, i) => { for (const cents of [-6, 6]) { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = n; o.detune.value = cents; o.start(); chain(o, gain(.16/(i+1)), f); } }); f.connect(g); g.connect(out); g.connect(wet); } return g; });
  const leaves = gain(0), flutter = gain(.7), wob = ctx.createOscillator(), wobble = gain(.3); wob.frequency.value = 3.1; wob.start(); chain(wob, wobble, flutter.gain);
  chain(loop(white, .9), filter('bandpass', 2600, .5), flutter, leaves, out);
  const drip = () => { const t = now() + .02, f = R(900, 1900), o = osc('sine', f, t, .2), g = env(gain(0), t, [[.004,R(.03,.09)],[.13,0]]), p = pan(R(-.9,.9)); o.frequency.exponentialRampToValueAtTime(f*1.7, t + .07); chain(o, g, p, out); p.connect(wet); };
  let nextDrip = 0;
  const api = {
    ctx, out,
    update({walk, zones, lit, sea}) {
      const t = now(); leaves.gain.setTargetAtTime(walk*(sea ? .05 : .13), t, .15); crickets.gain.setTargetAtTime(sea ? 0 : mix(.055, .012, zones[2])*(1 - lit*.6), t, sea ? .2 : 1); air.gain.setTargetAtTime(sea ? .15 : mix(.055,.03,lit), t, 1); murk.frequency.setTargetAtTime(sea ? 210 : 480, t, .4);
      pads[1].gain.setTargetAtTime((sea ? .10 + zones[1]*.12 : zones[1]*.22)*(1-lit), t, 1.5); pads[2].gain.setTargetAtTime(zones[2]*.16*(1-lit), t, 1.5);
      if (t > nextDrip) { drip(); if (sea) for (let i = 1; i < 4; i++) setTimeout(drip, i*R(60, 130)); nextDrip = t + (sea ? R(.6, 2.6) : R(.8, 4.5)); }
    },
    rumble(x, z, near) {                     // low and long, from where the elephant is standing
      const t = now() + .03, len = R(1.7, 2.6), p = ctx.createPanner(), g = env(gain(0), t, [[.35, .6 + near*.12],[len*.6, .48 + near*.1],[len, 0]]);
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.2; p.rolloffFactor = .8; p.positionX.value = x*1.6; p.positionY.value = 0; p.positionZ.value = -Math.max(z, .4);
      const purr = gain(.65), am = osc('sine', R(15,19), t, len + .1); chain(am, gain(.35), purr.gain);
      const tone = filter('lowpass', 300 + near*620, .9), body = filter('peaking', 170, 1.4); body.gain.value = 9;
      for (const [type, f, v] of [['sawtooth', R(48,56), .5],['sawtooth', R(72,82), .28],['sine', 36, .5]]) { const o = osc(type, f, t, len + .1); o.frequency.linearRampToValueAtTime(f*.86, t + len); chain(o, gain(v), purr); }
      chain(puff(t, len + .1), filter('lowpass', 240), gain(.35), purr); chain(purr, body, tone, g, p, out); const s = gain(.35); g.connect(s); s.connect(wet);
    },
    song(x, z, near) {                       // the octopus hums, low and sliding, from where it is
      const t = now() + .03, len = R(1.8, 2.8), p = ctx.createPanner(), g = env(gain(0), t, [[.5, .34 + near*.12],[len*.7, .26 + near*.1],[len, 0]]), a = R(150, 210), b = a*R(1.25, 1.7);
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2.2; p.rolloffFactor = .8; p.positionX.value = x*1.6; p.positionY.value = 0; p.positionZ.value = -Math.max(z, .4);
      for (const [mul, v] of [[1,.6],[2,.16],[3.01,.05]]) { const o = osc('sine', a*mul, t, len + .1); o.frequency.exponentialRampToValueAtTime(b*mul, t + len*.45); o.frequency.exponentialRampToValueAtTime(a*.82*mul, t + len); chain(o, gain(v), g); }
      chain(g, p, out); const s = gain(.8); g.connect(s); s.connect(wet);
    },
    gape() {                                 // a long creaking yawn
      const t = now() + .02, o = osc('sawtooth', 62, t, 1.7), f = filter('lowpass', 260, 3), g = env(gain(0), t, [[.3,.34],[1.1,.26],[1.6,0]]); o.frequency.linearRampToValueAtTime(105, t + .8); o.frequency.linearRampToValueAtTime(54, t + 1.6); f.frequency.linearRampToValueAtTime(900, t + .9); f.frequency.linearRampToValueAtTime(220, t + 1.6); chain(o, f, g, out); g.connect(wet);
    },
    gulp() {
      const t = now() + .02; for (const [at, f0, f1] of [[0,210,70],[.22,120,46]]) { const o = osc('sine', f0, t + at, .42); o.frequency.exponentialRampToValueAtTime(f1, t + at + .3); const g = env(gain(0), t + at, [[.02,.6],[.36,0]]); chain(o, g, out); g.connect(wet); }
      const f = filter('bandpass', 180, 1.1), g = env(gain(0), t, [[.6,.34],[2.4,.22],[3.6,0]]); f.frequency.linearRampToValueAtTime(620, t + 3); chain(puff(t, 3.7), f, g, out);
    },
    splash(v = 1) {
      const t = now() + .02, f = filter('lowpass', 3800), g = env(gain(0), t, [[.03,.42*v],[.35,.18*v],[1.5,0]]); f.frequency.exponentialRampToValueAtTime(260, t + 1.3); chain(puff(t, 1.6), f, g, out); g.connect(wet);
      for (let i = 0; i < 18*v; i++) { const a = t + .1 + Math.random()*1.7, f0 = R(320, 1100), o = osc('sine', f0, a, .16), b = env(gain(0), a, [[.006,R(.04,.13)],[.13,0]]), p = pan(R(-.9,.9)); o.frequency.exponentialRampToValueAtTime(f0*R(1.5,2.3), a + .1); chain(o, b, p, out); p.connect(wet); }
    },
    steps(dir) { for (let i = 0; i < 7; i++) { const t = now() + .4 + i*.95, o = osc('sine', 62, t, .5), g = env(gain(0), t, [[.012,.32],[.4,0]]), p = pan(dir*mix(-.8,.8,i/6)); o.frequency.exponentialRampToValueAtTime(30, t + .3); chain(o, g, p, out); chain(puff(t, .3), filter('lowpass', 300), env(gain(0), t, [[.01,.12],[.25,0]]), p); p.connect(wet); } },
    trumpet() {
      const t = now() + .02, g = env(gain(0), t, [[.05,.42],[.28,.34],[.45,.55],[1.35,.5],[1.75,0]]), shape = ctx.createWaveShaper(), pre = gain(1.3);
      shape.curve = Float32Array.from({length:513}, (_, i) => Math.tanh((i/256 - 1)*2.6)); shape.oversample = '2x';
      const vib = osc('sine', 23, t, 2), depth = gain(16); vib.connect(depth);
      for (const [mul, v] of [[1,.5],[1.503,.22],[2.01,.25]]) { const o = osc('sawtooth', 300*mul, t, 1.85); o.frequency.linearRampToValueAtTime(430*mul, t + .12); o.frequency.linearRampToValueAtTime(390*mul, t + .30); o.frequency.exponentialRampToValueAtTime(760*mul, t + .52); o.frequency.linearRampToValueAtTime(700*mul, t + 1.2); o.frequency.exponentialRampToValueAtTime(380*mul, t + 1.75); depth.connect(o.frequency); chain(o, gain(v), pre); }
      chain(puff(t, 1.8), filter('bandpass', 1500, .8), gain(.35), pre); pre.connect(shape);
      for (const [f, q, v] of [[720,1.6,1],[1500,2.2,.75],[2700,2.5,.4]]) chain(shape, filter('bandpass', f, q), gain(v), g);
      g.connect(out); const s = gain(.8); g.connect(s); s.connect(wet);
    },
    burst() {
      const t = now() + .02, sweep = filter('bandpass', 260, .7), g = env(gain(0), t, [[.25,.55],[.9,.3],[2.4,0]]); sweep.frequency.exponentialRampToValueAtTime(3200, t + .55); sweep.frequency.exponentialRampToValueAtTime(320, t + 2.3); chain(puff(t, 2.5), sweep, g, out); g.connect(wet);
      const boom = osc('sine', 95, t, 1.2); boom.frequency.exponentialRampToValueAtTime(34, t + .7); chain(boom, env(gain(0), t, [[.01,.7],[1.1,0]]), out);
      for (let i = 0; i < 14; i++) { const a = t + .15 + Math.pow(Math.random(), .8)*1.5, f = filter('lowpass', R(900,2600), 5), p = pan(R(-.95,.95)); f.frequency.exponentialRampToValueAtTime(180, a + .14); chain(puff(a, .2), f, env(gain(0), a, [[.004,R(.15,.4)],[.16,0]]), p, out); }
      [164.8,246.9,329.6,415.3,493.9,740].forEach((n, i) => { const a = t + .35 + i*.09, h = env(gain(0), a, [[.7,.085],[2.6,.06],[6,0]]); for (const c of [-5,5]) { const o = osc('triangle', n, a, 6.1); o.detune.value = c; o.connect(h); } chain(h, pan(i%2 ? .35 : -.35), out); h.connect(wet); });
    },
    animal(name, x = 0) {
      const t = now() + .02, p = pan(x*.8); p.connect(out); const s = gain(.5); p.connect(s); s.connect(wet);
      const voice = (type, f0, f1, at, len, v, lp = 4000, buzz = 0) => { const o = osc(type, f0, t+at, len+.02), g = env(gain(0), t+at, [[len*.15,v],[len*.6,v*.8],[len,0]]); o.frequency.exponentialRampToValueAtTime(f1, t+at+len); if (buzz) { const a = gain(1); chain(osc('square', buzz, t+at, len+.02), gain(.6), a.gain); chain(o, a, filter('lowpass', lp), g, p); } else chain(o, filter('lowpass', lp), g, p); };
      if (name === 'tiger') { voice('sawtooth', 88, 62, 0, 1.3, .5, 620, 24); chain(puff(t, 1.3), filter('bandpass', 420, .8), env(gain(0), t, [[.2,.28],[1.25,0]]), p); }
      else if (name === 'flamingo') [0,.24].forEach(a => voice('sawtooth', 430, 330, a, .19, .22, 1700));
      else if (name === 'toucan') [0,.27,.54].forEach(a => voice('square', 640, 480, a, .17, .13, 1900, 62));
      else if (name === 'frog') [0,.34].forEach(a => { voice('sawtooth', 210, 260, a, .12, .3, 1300, 48); voice('sawtooth', 270, 430, a+.13, .11, .3, 1500, 48); });
      else if (name === 'sloth') voice('sine', 1050, 720, 0, .85, .12);
      else if (name === 'snake') { chain(puff(t, 1.5), filter('highpass', 4200), env(gain(0), t, [[.08,.20],[.5,.13],[1.4,0]]), p); }
      else if (name === 'turtle') voice('sine', 190, 130, 0, 1.1, .34);
      else if (name === 'seahorse') [0,.11,.22,.33].forEach(a => voice('sine', 1300, 1500, a, .06, .13));
      else if (name === 'puffer') { voice('sine', 120, 340, 0, .5, .34); voice('triangle', 700, 260, .55, .3, .12); }
      else if (name === 'angler') voice('sawtooth', 74, 50, 0, 1.2, .42, 380, 17);
      else if (name === 'jelly') [523, 659, 784].forEach((f, i) => voice('sine', f, f*1.01, i*.16, 1.1, .09));
      else if (name === 'eel') { voice('sine', 300, 90, 0, .9, .25); chain(puff(t, 1.1), filter('bandpass', 700, 1), env(gain(0), t, [[.2,.14],[1,0]]), p); }
      else voice('triangle', 520, 780, 0, .25, .2);
    },
  };
  return api;
}
let sound = null, quiet = false;
try { quiet = localStorage.getItem('jungle-quiet') === '1'; } catch { /* storage may be off */ }
const soundLabel = () => { $('sound').querySelector('span').textContent = quiet ? 'Turn sound on' : 'Turn sound off'; $('sound').classList.toggle('muted', quiet); };
function wakeSound() {                       // browsers only allow sound after a press
  if (quiet) return;
  if (!sound) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { sound = makeSound(new A()); } catch { return; } }
  if (sound.ctx.state !== 'running') sound.ctx.resume().catch(() => {});
}
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, ev => { if (!ev.target.closest?.('#sound')) wakeSound(); }, true);
$('sound').addEventListener('click', () => { quiet = !quiet; soundLabel(); try { localStorage.setItem('jungle-quiet', quiet ? '1' : '0'); } catch { /* fine */ } if (quiet) sound?.ctx.suspend(); else wakeSound(); canvas.focus({preventScroll:true}); });
document.addEventListener('visibilitychange', () => { if (document.hidden) sound?.ctx.suspend(); else if (sound && !quiet) sound.ctx.resume().catch(() => {}); });
soundLabel();

// ---------- Tilting a phone ----------
let level = null;
function onTilt(e) {
  if (e.gamma == null) return;
  const side = Math.abs(screen.orientation?.angle ?? 0) === 90, x = side ? e.beta : e.gamma, y = side ? e.gamma : e.beta;
  level ??= {x, y}; level.x = mix(level.x, x, .004); level.y = mix(level.y, y, .004);          // whatever angle you hold it at becomes level
  S.tiltAim = {x:clamp((x - level.x)/22, -1, 1), y:clamp((y - level.y)/22, -1, 1)};
}
if (window.DeviceOrientationEvent) {
  if (!DeviceOrientationEvent.requestPermission) addEventListener('deviceorientation', onTilt);
  else if (!mouse) {                 // iPhones ask first, so it waits for a press on its own button
    $('tilt').hidden = false;
    $('tilt').addEventListener('click', async () => { try { if (await DeviceOrientationEvent.requestPermission() === 'granted') addEventListener('deviceorientation', onTilt); } catch { /* not allowed */ } $('tilt').hidden = true; });
  }
}

// ---------- Saving a picture ----------
async function snapshot() {
  const q = quality, size = Math.max(innerWidth, innerHeight), limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  quality = Math.min(2400, limit)/size; resize(); const drops = S.drops; S.drops = []; render(S.time); S.drops = drops;
  const blob = await new Promise(done => { canvas.toBlob(done, 'image/jpeg', .93); });
  quality = q; resize(); render(S.time); return blob;
}
async function savePicture() {
  const data = await snapshot(), filename = `${W.file} ${W.saves = (W.saves ?? 0) + 1}.jpg`; if (!data) return;
  try {
    const file = new File([data], filename, {type:data.type});
    if (!mouse && navigator.canShare?.({files:[file]})) return await navigator.share({files:[file]});
    const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('Picture saved.');
  } catch (err) {
    if (err?.name === 'AbortError') return;
    $('photo').querySelector('img').src = URL.createObjectURL(data); $('photo').hidden = false; $('photo').querySelector('button').focus();
  }
}
$('save').addEventListener('click', savePicture);
$('photo').querySelector('button').addEventListener('click', () => { URL.revokeObjectURL($('photo').querySelector('img').src); $('photo').hidden = true; $('save').focus(); });

const HOME = '/pink-elephant/';              // the pictures live in public/pink-elephant
async function fetchArt(name) {
  const folder = HOME + name;
  const list = await fetch(folder + 'manifest.json').then(r => { if (!r.ok) throw Error(folder); return r.json(); });
  return Promise.all(list.map(async m => { const r = await fetch(folder + m.file); if (!r.ok) throw Error(m.file); return picture(await r.blob(), m.kind, m.size, false, m.name); }));
}
function sortArt(loaded, into) {
  loaded.forEach(p => p.kind === 'part' ? parts[p.name] = p : p.kind === 'eyes' ? loaded.find(a => a.kind === 'animal' && a.name === p.name).eyes = p : (into[p.kind] ??= []).push(p));
}
let last = 0, slow = 0;
function frame(ms) {
  const dt = Math.min(.05, (ms - last)/1000 || .016), t = ms/1000;
  slow = mix(slow, ms - last, .04); last = ms;
  if (slow > 30 && slow < 200 && quality > .8 && t > 4) { quality = Math.max(.75, quality*.75); slow = 0; resize(); }   // keep it fluid on slower machines
  if (!book.isOpen) { step(dt, t); render(t); }
  requestAnimationFrame(frame);
}

try {
  if (!gl) throw Error('no webgl');
  setup(); resize();
  S.light = {x:vw/2, y:vh*.45}; hide();
  sortArt(await fetchArt('art/'), JUNGLE.art);
  requestAnimationFrame(frame);
} catch (err) {
  console.error(err);
  document.querySelector('h1').textContent = 'The jungle could not load';
  $('how').textContent = gl ? 'Reload the page to try again.' : 'This browser has WebGL turned off, which the jungle needs.';
}
