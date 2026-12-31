// Wet paint: a small oil paint simulation in WebGL 2, with no libraries.
// Two layers of pixels hold the paint, one wet and one dry. Every step the wet layer sags,
// spreads and dries, and the brush stamps colour into it along the pointer's path.

import { mountSweep } from './sweep.js';
import { FIRST_ANGLE, brushAngle, wayHint } from './brush-angle.js';
import { gripAt, handFor, holdFromBefore, keepHold, NEAR, tipFrom } from './handle-hold.js';
import { heldTool } from './held-tool.js';
import { fetchPainting, forgetPainting, keepPainting, keptPainting, tidyPaintings } from './kept-painting.js';
import { onMixes, readMixes, writeMixes } from './mixes.js';
import { paintSurface } from './paint-surface.js';
import { PAINTS } from './paints.js';
import { sketchPhoto } from './photo-sketch.js';
import { PACK, pictureFrom, sheetSize, shrink, slotOf, toPicture } from './saved-format.js';
import { SITE, canCopy, copyPicture, postTo } from './places.js';
import { savedCount } from './saved-count.js';
import { mountTints } from './tint-strip.js';
import { zoomView } from './zoom-view.js';

// ---- Things worth tuning -------------------------------------------------
export const FIRST_PAINT = 'Orange';
export const SIZES = [3, 5, 8, 11, 17, 24, 34, 46]; // brush radius in CSS px
export const FIRST_SIZE = 24;
// Tip shapes. wide and deep are half-measures relative to the brush size. power: how square the tip is.
// turns: a flat brush, so its angle matters. The visitor sets how that angle changes, and width comes from direction.
// pointed: how thin it gets with no pressure, for brushes that swell when pressed.
// size: how big it is beside the others. marks, amount and reach multiply those of the paint (see BODIES).
// soft: 1 leaves no hard edge. comb: 1 leaves gaps between clumps of hair. long and cuff: the head drawn in the hand.
// about: its page in the brush explorer, and what to say of it here.
export const TIPS = [
  ['Round', { wide: 1, deep: 1, power: 2, gap: 0.2, bristles: 'M9 17c-2 5 1 9 5 12 4-3 7-7 5-12z', about: ['round', 'An even line in every direction.'] }],
  ['Flat', { wide: 1.15, deep: 0.3, power: 8, turns: true, gap: 0.1, bristles: 'M7 17v11h14V17z', about: ['flat', 'A square end: broad one way, thin the other.'] }],
  ['Bright', { wide: 1.1, deep: 0.32, power: 8, turns: true, gap: 0.1, marks: 1.35, amount: 1.25, reach: 0.55, long: -12, bristles: 'M7 17v6h14v-6z', about: ['bright', 'Short, stiff hair for thick, ridged touches.'] }],
  ['Filbert', { wide: 1.1, deep: 0.5, power: 2.2, turns: true, gap: 0.1, long: 8, bristles: 'M8 17v6c0 5 3 7 6 7s6-2 6-7v-6z', about: ['filbert', 'A flat with a rounded end, so no hard corners.'] }],
  ['Angled', { wide: 1.2, deep: 0.24, power: 8, turns: true, gap: 0.1, bristles: 'M7 17v12l14-6v-6z', about: ['angled', 'Thin and slanted. Good for edges and ribbons.'] }],
  ['Fan', { wide: 1.2, deep: 0.12, power: 6, turns: true, gap: 0.06, size: 1.4, amount: 0.7, reach: 0.6, comb: 1, long: -4, cuff: 0.2, bristles: 'M10 17C8 21 4 24 1 26q13 8 26 0c-3-2-7-5-9-9z', about: ['fan', 'Separate fine lines, for grass, fur and soft blending.'] }],
  ['Rigger', { wide: 1, deep: 1, power: 2, gap: 0.2, pointed: 0.6, size: 0.2, marks: 0.3, amount: 0.8, reach: 4, trail: 5, long: 40, bristles: 'M12 17c0 6 1 10 2 15 1-5 2-9 2-15z', about: ['rigger', 'Long hair for thin lines that keep going.'] }],
  ['Dagger', { wide: 1, deep: 0.22, power: 3, gap: 0.08, pointed: 0.1, size: 0.8, marks: 0.4, amount: 0.8, reach: 2.2, long: 30, bristles: 'M9 17v4l9 11 1-15z', about: ['dagger', 'A hairline that swells as you slow down or press.'] }],
  ['Mop', { wide: 1.15, deep: 1, power: 2, gap: 0.15, size: 1.3, marks: 0.15, amount: 0.55, reach: 1.6, soft: 1, long: 6, cuff: 0.4, bristles: 'M8 17c-6 5-5 13 6 14 11-1 12-9 6-14z', about: ['mop', 'Big and soft. It leaves hardly any marks.'] }],
  ['Hake', { wide: 1.2, deep: 0.16, power: 8, turns: true, gap: 0.08, size: 1.7, marks: 0.45, amount: 0.55, reach: 1.1, soft: 0.45, long: -50, bristles: 'M2 17v8h24v-8z', about: ['hake', 'Very wide and soft, for skies and washes.'] }],
  ['Ink brush', { wide: 1, deep: 1, power: 2, gap: 0.12, pointed: 0.08, marks: 0.5, amount: 0.8, reach: 1.4, long: 22, bristles: 'M10 17c-3 5 1 10 4 15 3-5 7-10 4-15z', about: ['ink', 'From a hairline to a full belly as you slow down or press.'] }],
  ['House painter’s', { wide: 1.2, deep: 0.24, power: 8, turns: true, gap: 0.08, size: 1.6, marks: 1.5, amount: 1.1, reach: 0.8, long: -45, bristles: 'M4 17v10l2 2 2-2 3 2 3-2 3 2 3-2 2 2 2-2V17z', about: ['house', 'Wide and coarse, with uneven streaks.'] }],
  // The knife has no bristles: it lays a smooth, thick slab, scrapes what is under it and keeps more of what it picks up.
  ['Palette knife', { wide: 1.25, deep: 0.17, power: 10, gap: 0.08, knife: true, about: [null, 'Smooth, thick slabs. It scrapes wet paint along.'] }],
];
// How a flat brush turns. The words to go with each are in brush-angle.js.
export const WAYS = [
  ['hold', 'Hold angle'],
  ['turn', 'Turn it'],
  ['pen', 'I have a pen'],
];
const OLD_TIPS = ['Round', 'Flat', 'Angled', 'Palette knife']; // paintings kept before the others joined have only a number
// How thick the paint is mixed, from watery to stiff. Paint keeps its thickness on the canvas, so thick strokes stay
// put when the next color is thin.
// stiff: how firmly it holds its place, in doublings. Regular is 0; at -1 it runs when half as deep.
// amount: how much goes on in a stroke. marks: how deep the bristle marks are, and past 1, how coarse. reach: how far a loaded brush goes.
export const BODIES = [
  { name: 'Wash', stiff: -4, amount: 0.14, marks: 0.3, reach: 2, note: 'Watery. It runs, and what is under it shows through.' },
  { name: 'Thin', stiff: -2, amount: 0.45, marks: 0.65, reach: 1.4, note: 'Flows a little, smooths itself out and drips easily.' },
  { name: 'Regular', stiff: 0, amount: 1, marks: 1, reach: 1, note: 'Straight from the tube. It only drips where it is heaped up.' },
  { name: 'Thick', stiff: 1.5, amount: 1.4, marks: 1.4, reach: 0.75, note: 'Holds its bristle marks and hardly ever drips.' },
  { name: 'Impasto', stiff: 4, amount: 1.9, marks: 1.95, reach: 0.5, note: 'Stiff ridges that stay where you leave them.' },
];
export const FIRST_BODY = 'Regular';
// Canvas colors to paint on, after the toned grounds painters start from. The first is the plain paper.
// chalk: too dark for black outlines, so a drawing's lines are light instead.
// warm: close enough to the orange logo to hide it, so the logo goes black.
export const GROUNDS = [
  { name: 'White', hex: '#f7f7f5' },
  { name: 'Linen', hex: '#dccdae' },
  { name: 'Ochre', hex: '#d3a55e', warm: true },
  { name: 'Sienna', hex: '#c07a58', warm: true },
  { name: 'Green earth', hex: '#98a487' },
  { name: 'Blue gray', hex: '#93a3b1' },
  { name: 'Warm gray', hex: '#aea69b' },
  { name: 'Charcoal', hex: '#37373b', chalk: true },
  // Only offered with these painters' setups. weave: how strongly the threads show.
  { name: 'Primed canvas', hex: '#eee8da', weave: 0.35, setups: ['van-gogh', 'monet'] }, // lead white and chalk, bought ready to use
  { name: 'Jute', hex: '#b89a6b', weave: 1, setups: ['van-gogh'] }, // the rough sacking he and Gauguin shared in Arles
  { name: 'Gray priming', hex: '#d6cfca', weave: 0.35, setups: ['monet'] }, // the pale pinkish gray under his river scene in Dublin
  { name: 'White priming', hex: '#f3f0e8', weave: 0.35, setups: ['zorn'] }, // left showing through thin paint as the light
  { name: 'Brown ground', hex: '#ab8f6c', weave: 0.35, warm: true, setups: ['rembrandt'] }, // the toned layer he let show in the shadows, kept light enough for the outline
  { name: 'Gesso panel', hex: '#f5f1e6', setups: ['leonardo'] }, // smooth white gesso on poplar, so no threads
];
const WORDS = 'I painted this in my browser.'; // goes with a painting posted from a computer
const NUDGE = 25; // strokes before a one-time reminder that a painting can be shared
const DRY_SECONDS = 30; // the page stops animating this long after the last touch
const OPENING_SECONDS = 16; // or this long after the opening strokes, if nobody has painted. They stop moving by 14
const STEPS = 4; // simulation steps per 60th of a second
const MAX_CELLS = 620000; // simulation resolution cap, keeps phones smooth
const UNDO = 6;
const MIXES = 8; // how many of the visitor's own mixes and tints the paint box holds
const PHOTO_COLORS = 5; // how many colors come from a photo. Any after that are tints of them.
const BODY = 1.5; // how thick a stroke goes on
const RUNNY = 0.16; // how fast a drip falls
const GRIP = 1.45; // how thick paint must be before it starts to run
const PICKUP = 0.1; // how readily the brush takes up wet paint it crosses
const SMEAR = 0.42; // how far the brush drags wet paint along with it
const LEVEL = 0.05; // how quickly the thinnest paint smooths itself out
const DRYING = 0.00045; // lower stays workable for longer
const GHOST = 0.7; // how strongly a drawing's outline shows through one coat of paint
const BURY = [1.4, 3]; // paint this thick starts to hide the outline, then covers it
const DRAWN = [-700, -400, 2400, 1800]; // the viewBox shared by the starter drawings
const f1 = (v) => v.toFixed(5);
// ---------------------------------------------------------------------------

export function mountPaint(root) {
  const $ = (s) => root.querySelector(s);
  const scratch = root.hasAttribute('data-scratch'), // starts blank, and leaves the painting kept from other pages alone
    canvas = $('canvas'),
    hint = $('[data-hint]'),
    undoButton = $('[data-undo]'),
    tray = $('[data-tray]'),
    drawings = $('[data-drawings]'),
    // Panels that open above the paint box, one at a time.
    panels = [
      [$('[data-drawings-toggle]'), drawings],
      [$('[data-brush-toggle]'), $('[data-brush]')],
      [$('[data-ground-toggle]'), $('[data-grounds]')],
      [$('[data-artists-toggle]'), $('[data-artists]')],
      [$('[data-mix-toggle]'), $('[data-mini]')],
      [$('[data-keep-toggle]'), $('[data-keep]')],
    ],
    brushButton = panels[1][0],
    starters = [...drawings.querySelectorAll(':scope > button')],
    linesButton = $('[data-lines]'),
    clearButton = $('[data-clear]'),
    finishButton = $('[data-finish]'),
    dryButton = $('[data-dry]'),
    photoInput = $('[data-photo]'),
    photoButton = $('[data-photo-button]'),
    selfieButton = $('[data-selfie-button]'),
    camera = $('[data-camera]'),
    finished = $('[data-finished]'),
    finishedLines = $('[data-finished-lines]');

  // The controls are plain radio inputs in the markup; read whichever is checked.
  // If the browser meddles with the choices, say by restoring one that is no longer there, fall back to the first one.
  const chosen = (name) => {
    let input = $(`input[name="${name}"]:checked`);
    if (!input) {
      input = $(`input[name="${name}"][checked]`);
      input.checked = true;
    }
    return input;
  };
  const picked = (name) => +chosen(name).value;

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) {
    hint.textContent = "This browser can't run the paint. Try a recent version of Chrome, Safari, Firefox or Edge.";
    $('[data-box]').hidden = true;
  } else start();

  function start() {
    const VERT = `#version 300 es
  void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0,1); }`;
    // Wet paint: rgb = pigment x thickness, a = thickness.
    // Beside it, body = stiffness x thickness, so paint takes its stiffness along when it moves.
    // Dry paint: rgb = pigment of the surface, a = height of the relief.
    // Pigment is stored as Kubelka-Munk absorption over scattering (K/S), the model paint
    // makers use, softened by a power so dark paints don't swamp light ones.
    const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform sampler2D wet, dry, body; uniform vec2 res; uniform float unit;
  float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
  const float COVER=5.;
  #define MIXP .5
    vec3 toKS(vec3 c){ c=pow(c,vec3(2.2)); return pow((1.-c)*(1.-c)/(2.*c),vec3(MIXP)); }
    vec3 toRGB(vec3 k){ k=pow(max(k,0.),vec3(1./MIXP)); return pow(1.+k-sqrt(k*k+2.*k),vec3(1./2.2)); }
  `;
    const FRAG = {
      // Fill a new brush with clean paint.
      load: HEAD + `uniform vec3 pigment; out vec4 o; void main(){ o=vec4(pigment,1.); }`,
      // Each bristle takes up a little of the wet paint under it, and slowly gives way to clean paint.
      pick:
        HEAD +
        `
    uniform sampler2D skin; uniform vec2 at; uniform float radius,seed,knife; uniform vec3 pigment; out vec4 o;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec2 q=(gl_FragCoord.xy/vec2(textureSize(skin,0))*2.-1.)*1.45;
      vec4 b=texelFetch(skin,p,0), w=texture(wet,(at+q*radius)/res);
      float n=noise(gl_FragCoord.xy*.45+seed*40.);
      b.rgb=mix(b.rgb,w.rgb/max(w.a,1e-3),${f1(PICKUP)}*(.12+2.4*n*n*n)*(1.+knife)*smoothstep(.08,.8,w.a));
      b.rgb=mix(b.rgb,pigment,.03-.02*knife);
      o=b; }`,
      // Press the brush down once. A stroke is many of these close together.
      brush:
        HEAD +
        `
    uniform sampler2D skin; uniform vec2 at,dir,axis; uniform vec3 tip; uniform float radius,load,seed,still,travel,knife,stiff,amount,marks,soft,comb;
    layout(location=0) out vec4 o; layout(location=1) out float ob;
    void main(){
      vec2 p=gl_FragCoord.xy, q=p-at;
      // axis runs along the wide edge of the tip; tip = half width, half depth, squareness.
      vec2 t=abs(vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x))))/(radius*tip.xy);
      float r=max(t.x,t.y)>1.2?2.:pow(pow(t.x,tip.z)+pow(t.y,tip.z),1./tip.z);
      vec4 w=texelFetch(wet,ivec2(p),0);
      float b=texelFetch(body,ivec2(p),0).r;
      if(r>1.15){ o=w; ob=b; return; }
      // Thin paint tints what is under it more than it replaces it.
      float tint=min(1.,.2+.8*amount);
      float side=dot(q,vec2(-dir.y,dir.x))/unit, along=dot(p,dir)/unit;
      float hair=noise(vec2(side*.5+seed*31.,along*.01+seed*7.));
      // Stiff paint clumps between the bristles, so it leaves fewer, wider ridges that come and go along the stroke.
      float clump=noise(vec2(side*.2+seed*17.,along*.022+seed*3.))*.8+noise(vec2(side*.34,along*.09)+seed*23.)*.2;
      hair=mix(hair,smoothstep(.15,.85,clump),clamp(marks-1.,0.,.85));
      float rag=noise(vec2(side*.9,along*.06)+seed*13.);
      float edge=1.-smoothstep(.78+.14*rag,.98+.12*rag,r);
      edge=mix(edge,1.-smoothstep(.2,1.05,r),soft);
      // Clumps of hair with gaps between them. They stay put on the brush, so each draws its own line.
      if(comb>0.) edge*=mix(1.,smoothstep(.34,.52,noise(vec2(dot(q,axis)/(radius*tip.x)*15.+seed*50.,seed*9.))),comb);
      float bristle=mix(smoothstep(1.-load*1.25,1.12-load,hair),1.,clamp(load*1.5-.55,0.,1.))*edge;
      vec3 paint=texture(skin,q/radius/2.9+.5).rgb;
      if(knife>.5){
        if(still>.5){ o=w; ob=b; return; }
        // A clean-edged slab that breaks up over the paper as the knife empties.
        float across=dot(q,axis)/(radius*tip.x);
        float blade=1.-smoothstep(.92,1.04,r);
        float broken=smoothstep(1.05-load*1.15,1.3-load*1.15,noise(p/unit*.16+seed*9.)*.75+noise(p/unit*.5+seed*5.)*.35);
        float cover=blade*mix(broken,1.,smoothstep(.62,.9,load));
        // Paint squeezed out at the ends of the blade stands up in a ridge.
        float want=amount*${f1(BODY)}*(.62+.5*load+.9*smoothstep(.74,.93,abs(across))+(.16+.5*max(0.,marks-1.))*(hair-.5));
        vec4 back=texture(wet,(p-dir*travel*2.)/res);
        float drag=.62*blade*smoothstep(.05,.5,back.a)*smoothstep(.02,.3,w.a);
        w=mix(w,back,drag); b=mix(b,texture(body,(p-dir*travel*2.)/res).r,drag);
        w.rgb=mix(w.rgb,paint*w.a,.34*tint*cover); b=mix(b,stiff*w.a,.34*tint*cover);
        float a=mix(w.a,want,cover*(want>w.a?.34:.2));
        vec3 mixed=w.a>1e-3?w.rgb/w.a:paint;
        o=a>w.a?w+vec4(paint,1.)*(a-w.a):vec4(mixed,1.)*a;
        ob=a>w.a?b+stiff*(a-w.a):b*a/max(w.a,1e-4);
        return;
      }
      if(still>.5){ float add=.05*amount*edge*step(w.a,9.); o=w+vec4(paint,1.)*add; ob=b+stiff*add; return; }
      // Drag what is wet along the stroke, unevenly, so it streaks instead of blurring.
      vec4 back=texture(wet,(p-dir*travel*1.6)/res);
      float drag=${f1(SMEAR)}*bristle*(.25+.75*hair)*smoothstep(.05,.5,back.a)*smoothstep(.02,.3,w.a);
      w=mix(w,back,drag); b=mix(b,texture(body,(p-dir*travel*1.6)/res).r,drag);
      float swap=.17*tint*bristle*(.35+.9*hair);
      w.rgb=mix(w.rgb,paint*w.a,swap); b=mix(b,stiff*w.a,swap);
      float want=amount*${f1(BODY)}*(.45+.55*load)*max(.12,1.+marks*(1.1*hair-.55))*bristle;
      float add=max(.012*amount*bristle*step(w.a,min(4.*amount,4.5)),.3*(want-w.a));
      o=w+vec4(paint,1.)*add; ob=b+stiff*add;
    }`,
      // Gravity, spreading and drying of the wet layer.
      flow:
        HEAD +
        `
    uniform float dryRate; uniform sampler2D grip;
    layout(location=0) out vec4 o; layout(location=1) out float ob;
    bool off(ivec2 p){ return p.x<0||p.y<0||p.x>=int(res.x)||p.y>=int(res.y); }
    vec4 W(ivec2 p){ return off(p)?vec4(0):texelFetch(wet,p,0); }
    float B(ivec2 p){ return off(p)?0.:texelFetch(body,p,0).r; }
    float stiffness(float b,float a){ return a>1e-4?clamp(b/a,-6.,6.):0.; }
    float hold(ivec2 p){ return texelFetch(grip,p,0).r; }
    // h is how deep the paint would have to be to push as hard at regular stiffness.
    float fall(ivec2 p,float h){ float e=max(0.,h-hold(p)); return ${f1(RUNNY)}*e*e/(e*e+1.2); }
    float leak(float h){ return .012*smoothstep(1.5,5.,h); }
    // Paint creeps sideways into the channels where drips form.
    float pull(ivec2 from,ivec2 to,float h){ if(to.x<0||to.x>=int(res.x)) return 0.;
      return leak(h)+.3*clamp(hold(from)-hold(to),0.,.24)*smoothstep(1.5,3.5,h); }
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy), U=p+ivec2(0,1), D=p+ivec2(0,-1), L=p+ivec2(-1,0), R=p+ivec2(1,0);
      vec4 c=W(p), up=W(U), l=W(L), r=W(R), dn=W(D);
      if(c.a+up.a+l.a+r.a+dn.a<=0.){ o=vec4(0); ob=0.; return; }
      float bc=B(p), bu=B(U), bl=B(L), br=B(R), bd=B(D);
      float kc=stiffness(bc,c.a), ku=stiffness(bu,up.a), kl=stiffness(bl,l.a), kr=stiffness(br,r.a), kd=stiffness(bd,dn.a);
      float hc=c.a*exp2(-kc), hu=up.a*exp2(-ku), hl=l.a*exp2(-kl), hr=r.a*exp2(-kr), hd=dn.a*exp2(-kd);
      float stay=1.-fall(p,hc)-2.*leak(hc)-pull(p,L,hc)-pull(p,R,hc);
      float iu=fall(U,hu)+leak(hu), il=pull(L,p,hl), ir=pull(R,p,hr), id=leak(hd);
      vec4 s=c*stay+up*iu+l*il+r*ir+dn*id;
      float b=bc*stay+bu*iu+bl*il+br*ir+bd*id;
      // Where two wet colors touch, pigment creeps across even though the paint stays put. Stiff paint creeps less.
      // Paint thinner than regular also evens out, which softens its bristle marks.
      #define SEEP(n,bn,kn) if(c.a>.05&&n.a>.05) s.rgb+=.0016*exp2(-max(0.,max(kc,kn)))*min(min(c.a,n.a),1.5)*(n.rgb/n.a-c.rgb/c.a); \
        if(c.a>.01&&n.a>.01){ float even=${f1(LEVEL)}*clamp(-max(kc,kn)*.25,0.,1.); s+=even*(n-c); b+=even*(bn-bc); }
      SEEP(up,bu,ku) SEEP(dn,bd,kd) SEEP(l,bl,kl) SEEP(r,br,kr)
      float loss=min(s.a,dryRate*(.35+.65*smoothstep(0.,1.5,s.a)));
      float left=s.a>1e-4?(s.a-loss)/s.a:0.;
      o=s*left; ob=b*left;
    }`,
      // What the wet layer lost becomes part of the dry one, with no visible jump.
      set:
        HEAD +
        `
    uniform float dryRate; out vec4 o;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 w=texelFetch(wet,p,0), d=texelFetch(dry,p,0);
      float dh=min(w.a,dryRate*(.35+.65*smoothstep(0.,1.5,w.a)));
      if(dh>0.) d.rgb=mix(d.rgb,w.rgb/max(w.a,1e-4),1.-exp(-COVER*dh));
      d.a=min(d.a+dh*.55,6.); o=d; }`,
      // Dry everything at once: the whole wet layer goes into the dry one.
      dry:
        HEAD +
        `out vec4 o;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 w=texelFetch(wet,p,0), d=texelFetch(dry,p,0);
      if(w.a>0.) d.rgb=mix(d.rgb,w.rgb/max(w.a,1e-4),1.-exp(-COVER*w.a));
      d.a=min(d.a+w.a*.55,6.); o=d; }`,
      // How well each spot of paper holds paint. Low spots become the drips.
      grain:
        HEAD +
        `out vec4 o; void main(){ vec2 u=gl_FragCoord.xy/unit;
      float n=noise(vec2(u.x*.075,u.y*.004+3.)), m=noise(vec2(u.x*.3,u.y*.012));
      o=vec4(${f1(GRIP)}+2.6*smoothstep(.12,.85,n)+.3*m); }`,
      copy:
        HEAD +
        `uniform sampler2D src, srcBody; uniform vec2 off; layout(location=0) out vec4 o; layout(location=1) out float ob;
    void main(){ ivec2 p=ivec2(gl_FragCoord.xy+off), s=textureSize(src,0);
      bool none=p.x<0||p.y<0||p.x>=s.x||p.y>=s.y;
      o=none?vec4(0):texelFetch(src,p,0); ob=none?0.:texelFetch(srcBody,p,0).r; }`,
      show:
        HEAD +
        `
    // eye: the part of the painting on show, from its bottom left. crisp: the part that detail holds a sharper outline of.
    uniform sampler2D outline, detail; uniform float lines, weave, top; uniform vec2 view; uniform vec4 eye, crisp; uniform vec3 paper, ink; out vec4 o;
    // Up close the paint's cells are bigger than the screen's pixels, so round them off with a cubic curve.
    vec4 see(sampler2D t,vec2 u){
      if(eye.z>.99) return texture(t,u);
      vec2 p=u*res-.5, f=fract(p), i=p-f;
      vec2 a=(1.-f)*(1.-f)*(1.-f)/6., b=2./3.-f*f*(1.-f*.5), c=2./3.-(1.-f)*(1.-f)*(.5+f*.5), d=f*f*f/6.;
      vec2 l=a+b, r=c+d, x=(i-.5+b/l)/res, y=(i+1.5+d/r)/res;
      return (texture(t,x)*l.x+texture(t,vec2(y.x,x.y))*r.x)*l.y+(texture(t,vec2(x.x,y.y))*l.x+texture(t,y)*r.x)*r.y; }
    float H(vec2 u){ return min(see(wet,u).a,5.)+see(dry,u).a; }
    void main(){
      vec2 u=eye.xy+gl_FragCoord.xy/view*eye.zw, e=1./res;
      if(u.x<0.||u.y<0.||u.x>1.||u.y>1.){ o=vec4(paper*.84,1.); return; } // past the edge of the painting
      vec4 w=see(wet,u), d=see(dry,u);
      // Threads over and under each other. Paint fills the gaps, so they fade under a thick coat.
      vec2 th=u*res/unit/mix(2.6,4.2,weave);
      float over=mod(floor(th.x)+floor(th.y),2.);
      vec2 bow=abs(fract(th)-.5)*2.;
      float thread=1.+weave*.2-weave*(.3*pow(over>.5?bow.x:bow.y,2.)+.16*noise(floor(over>.5?th.yx*vec2(.12,1.):th*vec2(.12,1.))+3.));
      vec3 cloth=min(paper*thread,vec3(.985));
      vec3 under=mix(toKS(cloth),d.rgb,step(1e-3,d.a)*smoothstep(0.,.03,d.a));
      vec3 K=mix(under,w.rgb/max(w.a,1e-4),1.-exp(-COVER*w.a));
      // The outline is printed on the paper. One coat tints it, a thick one hides it.
      // Dry height is .55 of the wet paint it came from, so the line holds steady as paint dries.
      float coat=w.a+d.a/.55;
      vec2 q=(u-crisp.xy)/max(crisp.zw,1e-4);
      bool sharp=crisp.z>0.&&q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.;
      float print=sharp?texture(detail,q).r:texture(outline,u).r;
      // The lines fade out behind the site header so its links stay readable.
      float clear=top>0.?clamp((view.y-gl_FragCoord.y-top*.7)/(top*.4),0.,1.):1.;
      float line=lines*clear*(1.-print)*mix(1.,${f1(GHOST)},smoothstep(.02,.3,coat))*(1.-smoothstep(${f1(BURY[0])},${f1(BURY[1])},coat));
      K=mix(K,toKS(ink),line);
      vec3 col=toRGB(K);
      // On bare paper the line is a plain mix of the two colors, which keeps soft pencil soft and edges smooth.
      col=mix(mix(cloth,ink,line),col*mix(thread,1.,smoothstep(.2,1.6,coat)),smoothstep(.02,.25,coat));
      vec2 g=vec2(H(u+vec2(e.x,0))-H(u-vec2(e.x,0)),H(u+vec2(0,e.y))-H(u-vec2(0,e.y)));
      vec3 n=normalize(vec3(-g*.42,1.));
      vec3 light=normalize(vec3(-.45,.65,.75));
      float dif=dot(n,light)/light.z;
      col*=mix(1.,clamp(dif,.55,1.25),.55);
      float wetness=smoothstep(.15,1.2,w.a);
      float spec=pow(max(dot(n,normalize(light+vec3(0,0,1))),0.),mix(18.,70.,wetness));
      float flat0=pow(normalize(light+vec3(0,0,1)).z,mix(18.,70.,wetness));
      col+=max(0.,spec-flat0)*mix(.05,.75,wetness);
      o=vec4(col,1.);
    }`,
    };
    for (const [name, code] of Object.entries(PACK)) FRAG[name] = HEAD + code;
    const prog = {};
    for (const [name, src] of Object.entries(FRAG)) {
      const p = gl.createProgram();
      for (const [type, text] of [
        [gl.VERTEX_SHADER, VERT],
        [gl.FRAGMENT_SHADER, src],
      ]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(name, gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      const at = {},
        n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(p, i).name;
        at[u] = gl.getUniformLocation(p, u);
      }
      prog[name] = { p, at };
    }
    gl.bindVertexArray(gl.createVertexArray());

    let W = 0,
      H = 0,
      scale = 0, // paint cells per CSS px
      wet,
      dry,
      grip,
      history = [];
    // The drawing's lines: all of them, and the part on show drawn again at full sharpness when zoomed in.
    const [outline, detail] = [0, 1].map(() => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]));
      return tex;
    });
    let crisp = null; // the view the sharper lines were drawn for
    /** kind 'wet' adds the second sheet that holds the paint's stiffness. */
    const layer = (w, h, kind) => {
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      const sheet = (slot, inside, format) => {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, format, gl.HALF_FLOAT, null);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
          [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, tex, 0);
        return tex;
      };
      const tex = sheet(gl.COLOR_ATTACHMENT0, gl.RGBA16F, gl.RGBA);
      let body = null;
      if (kind === 'wet') {
        body = sheet(gl.COLOR_ATTACHMENT1, gl.R16F, gl.RED);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      }
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, body, fbo, w, h };
    };
    const free = (l) => {
      gl.deleteTexture(l.tex);
      gl.deleteTexture(l.body);
      gl.deleteFramebuffer(l.fbo);
    };
    const pair = (w, h, kind) => ({ now: layer(w, h, kind), next: layer(w, h, kind) });
    const swap = (q) => {
      [q.now, q.next] = [q.next, q.now];
    };

    const run = (name, target, set = {}) => {
      const { p, at } = prog[name];
      gl.useProgram(p);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fbo : null);
      gl.viewport(0, 0, target ? target.w : canvas.width, target ? target.h : canvas.height);
      const bind = (u, tex, slot) => {
        if (at[u]) {
          gl.activeTexture(gl.TEXTURE0 + slot);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(at[u], slot);
        }
      };
      bind('wet', wet.now.tex, 0);
      bind('dry', dry.now.tex, 1);
      if (set.src) {
        bind('src', set.src.tex, 2);
        bind('srcBody', set.src.body ?? set.src.tex, 7);
      }
      if (grip) bind('grip', grip.tex, 3);
      if (set.skin) bind('skin', set.skin.tex, 4);
      bind('outline', outline, 5);
      bind('detail', detail, 8);
      bind('body', wet.now.body, 6);
      if (at.res) gl.uniform2f(at.res, W, H);
      if (at.unit) gl.uniform1f(at.unit, scale);
      for (const [k, v] of Object.entries(set)) {
        if (k === 'src' || k === 'skin' || !at[k]) continue;
        if (typeof v === 'number') gl.uniform1f(at[k], v);
        else gl['uniform' + v.length + 'fv'](at[k], v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const toPigment = (hex) =>
      rgb(hex).map((v) => {
        const c = Math.min(0.985, Math.max(v, 0.06)) ** 2.2;
        return ((1 - c) ** 2 / (2 * c)) ** 0.5;
      });
    let tubes = PAINTS; // the paints on the shelf, before any mixes
    let colors = tubes.map(([, hex]) => hex);
    let pigments = colors.map(toPigment);
    let ground = GROUNDS[0]; // the color of the canvas
    const setups = JSON.parse($('[data-setups]').textContent),
      works = $('[data-works]'); // the drawings that come with a setup
    let setup = null, // the painter whose things are out, if any
      regular = false; // whether the regular paints are standing in for theirs

    // A painting that was saved on another screen keeps its shape. It is shown whole, with table around it.
    let fixed = null; // { w, h, shown }: its size in cells, and its width on screen when last laid out
    function fitSheet() {
      if (!fixed) return ['width', 'height', 'inset'].forEach((side) => canvas.style.removeProperty(side));
      const room = [root.clientWidth, root.clientHeight],
        k = Math.min(room[0] / fixed.w, room[1] / fixed.h),
        [w, h] = [fixed.w, fixed.h].map((v) => Math.max(1, Math.round(v * k)));
      // In the middle of what the header and the paint box leave free, if it fits there.
      const top = headerDepth(),
        free = trayTop() - top,
        y = Math.max(0, Math.min(room[1] - h, top + (free - h) / 2));
      Object.assign(canvas.style, { width: `${w}px`, height: `${h}px`, inset: `${Math.round(y)}px auto auto ${Math.round((room[0] - w) / 2)}px` });
      if (page) for (const k of ['x', 'y', 'zoom']) page[k] *= w / fixed.shown;
      fixed.shown = w;
      scale = fixed.w / w;
    }
    /** Where the paint box begins, from the top of the root. */
    const trayTop = () => tray.getBoundingClientRect().top - root.getBoundingClientRect().top;
    function resize() {
      if (root.clientWidth && root.clientHeight) fitSheet();
      const cw = canvas.clientWidth,
        ch = canvas.clientHeight,
        dpr = Math.min(devicePixelRatio || 1, 2);
      if (!cw || !ch) return;
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      // Keep the scale chosen at load, so paint already on the page stays the same size.
      if (!scale) scale = Math.min(dpr, Math.sqrt(MAX_CELLS / (cw * ch)));
      root.style.setProperty('--header', `${headerDepth()}px`); // open panels stay clear of it
      // An untouched drawing refits the new size. A painted one stays put under its paint.
      if (page && !painted) place(page);
      printPage();
      const w = fixed?.w ?? Math.max(1, Math.round(cw * scale)),
        h = fixed?.h ?? Math.max(1, Math.round(ch * scale));
      if (resting) resting.x > cw || resting.y > ch ? layDown() : showResting();
      zoom.refit();
      if (w === W && h === H) {
        show();
        return;
      }
      const old = wet && { wet, dry, H };
      W = w;
      H = h;
      wet = pair(w, h, 'wet');
      dry = pair(w, h);
      if (grip) free(grip);
      grip = null;
      const g = layer(w, h);
      run('grain', g);
      grip = g;
      if (old) {
        for (const [from, to] of [
          [old.wet, wet],
          [old.dry, dry],
        ]) {
          run('copy', to.now, { src: from.now, off: [0, old.H - H] }); // anchored to the top
          free(from.now);
          free(from.next);
        }
        forgetHistory();
      }
      show();
      wake();
    }

    /** What part of the painting a view takes in, measured from its bottom left as the shader does. */
    const eyeOf = ({ zoom, x, y }) => [x / canvas.clientWidth, 1 - y / canvas.clientHeight - 1 / zoom, 1 / zoom, 1 / zoom];
    /** Without a size this fills the canvas. whole: all of the painting, however far in the visitor is. */
    const render = ({ sheet = rgb(ground.hex), whole = false, size = [canvas.width, canvas.height] } = {}) =>
      run('show', { fbo: null, w: size[0], h: size[1] }, {
        view: size,
        eye: whole ? [0, 0, 1, 1] : eyeOf(view),
        crisp: crisp && !whole ? eyeOf(crisp) : [0, 0, 0, 0],
        top: whole ? 0 : (headroom * canvas.width) / canvas.clientWidth,
        paper: sheet,
        ink: ground.chalk ? [0.93, 0.93, 0.91] : [0.1, 0.1, 0.1],
        lines: lines ? 1 : 0,
        weave: ground.weave ?? 0,
      });
    function show() {
      render();
      zoom.stale();
    }
    /** A small copy of the whole painting for the map, by way of a corner of the screen's own canvas. */
    function drawMap(sheet) {
      // Bigger than it needs to be, then shrunk, or thin lines would break up.
      const { width, height } = sheet,
        k = Math.min(3, canvas.width / width, canvas.height / height),
        [w, h] = [Math.round(width * k), Math.round(height * k)],
        c = sheet.getContext('2d');
      render({ whole: true, size: [w, h] });
      c.imageSmoothingQuality = 'high';
      c.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, width, height);
      render();
    }

    function step() {
      // Speeds are per cell, so scale drying to match and keep drip length the same on every screen.
      const dryRate = DRYING / scale;
      run('set', dry.next, { dryRate });
      run('flow', wet.next, { dryRate });
      swap(dry);
      swap(wet);
    }

    /** swap: another setup is about to come out, so undo has to bring this one back. */
    function remember(swap = false) {
      const s = { wet: layer(W, H, 'wet'), dry: layer(W, H), work, page, painted, damp, setup, regular, ground, swap };
      run('copy', s.wet, { src: wet.now, off: [0, 0] });
      run('copy', s.dry, { src: dry.now, off: [0, 0] });
      history.push(s);
      if (history.length > UNDO) {
        const o = history.shift();
        free(o.wet);
        free(o.dry);
      }
      undoButton.disabled = false;
    }

    function forgetHistory() {
      history.splice(0).forEach((s) => [s.wet, s.dry].forEach(free));
      undoButton.disabled = true;
    }

    function press(b, x, y, dir, travel, still) {
      const r = b.radius * scale * swell(b),
        pigment = pigments[b.paint],
        { wide, deep, power } = b.tip,
        reach = r * 1.45;
      const a = (b.degrees * Math.PI) / 180,
        axis = b.degrees === null ? [-dir[1], dir[0]] : [Math.cos(a), Math.sin(a)];
      if (!still) {
        run('pick', b.skin.next, { skin: b.skin.now, at: [x, y], radius: r, seed: b.seed, pigment, knife: b.tip.knife ? 1 : 0 });
        swap(b.skin);
      }
      const x0 = Math.max(0, Math.floor(x - reach)),
        y0 = Math.max(0, Math.floor(y - reach));
      const w = Math.min(W, Math.ceil(x + reach)) - x0,
        h = Math.min(H, Math.ceil(y + reach)) - y0;
      if (w <= 0 || h <= 0) return;
      // Only touch the pixels under the brush, then copy them back.
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(x0, y0, w, h);
      run('brush', wet.next, {
        skin: b.skin.now,
        at: [x, y],
        dir,
        axis,
        tip: [wide, deep, power],
        radius: r,
        load: b.load,
        seed: b.seed,
        still: still ? 1 : 0,
        knife: b.tip.knife ? 1 : 0,
        travel,
        stiff: b.body.stiff,
        amount: b.body.amount * (b.tip.amount ?? 1),
        marks: b.body.marks * (b.tip.marks ?? 1),
        soft: b.tip.soft ?? 0,
        comb: b.tip.comb ?? 0,
      });
      gl.disable(gl.SCISSOR_TEST);
      gl.activeTexture(gl.TEXTURE0);
      for (const [slot, tex] of [
        [gl.COLOR_ATTACHMENT1, wet.now.body],
        [gl.COLOR_ATTACHMENT0, wet.now.tex],
      ]) {
        gl.readBuffer(slot);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, w, h);
      }
    }
    /** How much of its full width a pointed brush has reached. */
    const swell = ({ tip, pressed }) => (tip.pointed ? tip.pointed + (1 - tip.pointed) * pressed : 1);
    function dab(b, x, y, still) {
      if (!b.skin) {
        b.skin = pair(48, 48);
        run('load', b.skin.now, { pigment: pigments[b.paint] });
      }
      const to = [x * scale, H - y * scale];
      if (still) {
        press(b, ...to, b.dir, 0, true);
        b.at = to;
        b.set = true;
        return;
      }
      if (!b.at) {
        b.at = to;
        if (b.degrees !== null || b.tip.power === 2) {
          press(b, ...to, b.dir, 0);
          b.set = true;
        }
        return;
      }
      const gap = Math.max(1, b.radius * scale * swell(b) * b.tip.gap),
        trail = ((b.tip.trail ?? 0) / b.zoom) * scale; // long hair is pulled along behind the hand, which rounds off its shakes
      let dx = to[0] - b.at[0],
        dy = to[1] - b.at[1],
        dist = Math.hypot(dx, dy);
      // A flat or angled tip lands once it knows which way the stroke is heading.
      if (!b.set) {
        if (dist < (5 / b.zoom) * scale) return;
        b.dir = [dx / dist, dy / dist];
        b.set = true;
      }
      while (dist >= gap + trail) {
        // Pressure and angle ease in along the stroke, so its width never jumps.
        const near = Math.min(1, gap / (b.radius * scale * 0.5));
        b.pressed += (b.press - b.pressed) * near;
        if (b.degrees !== null) b.degrees += (((((angle.degrees - b.degrees) % 180) + 270) % 180) - 90) * near;
        // Ease the angle so the bristles swing round corners.
        let ux = b.dir[0] * 0.6 + (dx / dist) * 0.4,
          uy = b.dir[1] * 0.6 + (dy / dist) * 0.4,
          m = Math.hypot(ux, uy);
        b.dir = m > 0.2 ? [ux / m, uy / m] : [dx / dist, dy / dist];
        b.at = [b.at[0] + (dx / dist) * gap, b.at[1] + (dy / dist) * gap];
        b.load = Math.max(0.36, b.load - gap / scale / (520 + b.radius * 38) / b.body.reach / (b.tip.reach ?? 1)); // the brush runs low as you go
        press(b, ...b.at, b.dir, gap);
        dx = to[0] - b.at[0];
        dy = to[1] - b.at[1];
        dist = Math.hypot(dx, dy);
      }
    }
    const newBrush = (paint, radius, tip, body = BODIES.find(({ name }) => name === FIRST_BODY)) => ({
      paint,
      body,
      radius,
      tip: TIPS[tip][1],
      degrees: null, // the angle a flat brush is held at, or null if it follows the stroke, like the dagger
      press: 1, // how hard the hand presses, and how far the hairs have given way
      pressed: 1,
      set: false,
      load: 1,
      seed: Math.random(),
      at: null,
      dir: [0, -1],
      skin: null,
      x: 0,
      y: 0,
      moved: false,
      zoom: 1, // how far in the painting was. x, y and radius are measured on the painting, not the screen.
    });

    // ---- Input ----
    const brushes = new Map();
    // Looking closer. The brush stays the same size on screen, so it paints finer the further in you are.
    let headroom = 0, // how far the site header hangs over the sheet
      lastSpot = null; // where the brush last painted
    const zoom = zoomView({
      root,
      canvas,
      room: () => ({ top: headroom, bottom: Math.max(0, canvas.offsetTop + canvas.clientHeight + 28 - (tray.inert ? root.clientHeight : trayTop())) }), // 28: its tab
      busy: () => brushes.size > 0,
      spot: () => lastSpot,
      changed: () => {
        if (side) showResting(); // the finest brushes grow a little on screen as you go in
        if (!going) show();
      },
      settled: () => {
        printDetail();
        show();
        if (touched || page) changed(); // so it comes back to the same place
      },
      drawMap,
      say: (text) => say(text),
    });
    const view = zoom.view;
    const sweep = mountSweep(root, canvas);
    // Short messages use the same spot as the opening hint.
    let quiet = 0;
    function say(text, stay) {
      clearTimeout(quiet);
      hint.textContent = text;
      hint.classList.remove('gone');
      if (!stay) quiet = setTimeout(() => hint.classList.add('gone'), 2600);
    }
    /** The same, with a way back beside it. */
    function sayWithUndo(text) {
      say(text, true);
      const back = document.createElement('button');
      back.type = 'button';
      back.textContent = 'Undo';
      back.addEventListener('click', () => {
        undo();
        hint.classList.add('gone');
        clearButton.focus({ preventScroll: true });
      });
      hint.append(' ', back);
      quiet = setTimeout(() => hint.classList.add('gone'), 4000);
    }
    // The brush or knife shows where it paints: always under a mouse, and only while painting for a finger.
    // A pen is a brush already, so it gets neither the picture nor a handle to hold.
    // Held by its handle, it stays on the paper between strokes, so you can see where to take hold of it.
    const toolArt = $('[data-tool]');
    const tool = heldTool(toolArt);
    // Flat brushes: how the angle changes is up to the visitor.
    const dial = $('[data-dial]'),
      ways = $('[data-ways]');
    let penSeen = false,
      penInUse = false, // from the first touch of a pen until a mouse paints
      second = null; // a second finger, turning the brush
    const angle = brushAngle(dial, { changed: redraw, keys: () => way() === 'turn' && visible && (brushes.size > 0 || toolArt.classList.contains('by-mouse')) });
    const inHand = () => TIPS[picked('tip')][1];
    /** How the brush in hand turns, or null if its angle makes no difference. */
    function way() {
      return inHand().turns ? chosen('way').value : null;
    }
    const setWay = (to) => {
      $(`input[name="way"][value="${to}"]`).checked = true;
      showWay();
    };
    function showWay() {
      const now = way();
      ways.hidden = !now;
      dial.hidden = !now;
      if (now) $('[data-way-note]').textContent = wayHint(now);
    }
    ways.addEventListener('change', showWay);
    /** How big the brush is on screen. The paint can't hold a line finer than 1.2 px of the painting. */
    const radiusOf = (tip) => Math.max(1.2 * view.zoom, SIZES[picked('size')] * (tip.size ?? 1));
    /** A pen knows how hard it is pressed. A mouse or finger doesn't, so a quick stroke counts as a light one. */
    const pressure = (e, speed) => (e.pointerType === 'pen' && e.pressure > 0 ? Math.min(1, e.pressure * 1.5) : 0.95 * (1 - 0.65 * Math.min(1, speed / 1.6)));
    let facing = [1, 0]; // which way the tip's wide edge last pointed
    let side = holdFromBefore(), // which hand has the handle, or 0 for painting right under the pointer
      resting = null; // where the brush was left on the paper
    /** How a brush is held. It stays the same through a stroke. */
    function holding(tip, radius) {
      if (!side) return null;
      const box = canvas.getBoundingClientRect();
      // With the paint box open, the bottom of the paper is covered anyway, so the gap stays the same all the way down.
      const bottom = tray.inert ? Math.min(box.height, innerHeight - box.top) : Infinity;
      return { side, grip: gripAt(tip, radius), width: box.width, bottom, slip: [0, 0] };
    }
    /** Where a pointer puts the paint, from the top left of the sheet on screen. */
    function landing(e, box, held) {
      const x = e.clientX - box.left,
        y = e.clientY - box.top;
      return held ? tipFrom(x - held.slip[0], y - held.slip[1], held) : { x, y };
    }
    function hold(e, b) {
      if (zoom.moving) return;
      const mouse = e.pointerType === 'mouse';
      const leaning = e.pointerType === 'pen' && way() === 'pen';
      if (!b && leaning) angle.lean(e);
      if (e.pointerType === 'pen' || (!b && !mouse)) return;
      if (b && b !== [...brushes.values()].pop()) return; // with several fingers down, follow the newest
      const tip = b?.tip ?? inHand(),
        radius = b ? b.radius * b.zoom : radiusOf(tip),
        held = b ? b.held : holding(tip, radius);
      draw(landing(e, canvas.getBoundingClientRect(), held), { b, tip, radius, held, touch: !mouse });
      toolArt.classList.toggle('by-mouse', mouse);
    }
    let drawn = null; // what was drawn last, to draw again when the brush turns
    function redraw() {
      if (drawn && toolArt.classList.contains('held')) draw(...drawn);
    }
    function draw(at, { b, tip, radius, held, touch }) {
      drawn = [at, { b, tip, radius, held, touch }];
      if (b?.set) facing = [-b.dir[1], -b.dir[0]]; // the paint's y axis runs up, the screen's runs down
      const turned = tip.turns && (!b || b.degrees !== null),
        a = (angle.degrees * Math.PI) / 180;
      if (held) resting = { x: at.x, y: at.y };
      tool.show({
        x: at.x + canvas.offsetLeft,
        y: at.y + canvas.offsetTop,
        tip,
        radius: radius * (b ? swell(b) : 1),
        color: colors[b?.paint ?? picked('paint')],
        axis: turned ? [Math.cos(a), -Math.sin(a)] : facing,
        touch,
      });
    }
    /** Redraw the brush where it lies, after a change of color, size or hand. */
    function showResting() {
      if (!side) tool.hide();
      if (!side || !resting) return;
      const tip = inHand(),
        radius = radiusOf(tip);
      const held = holding(tip, radius),
        hand = handFor(resting.x, resting.y, held);
      draw({ ...tipFrom(hand.x, hand.y, held), ...resting }, { tip, radius, held, touch: true });
      toolArt.classList.remove('by-mouse');
    }
    canvas.addEventListener('pointerleave', (e) => {
      if (!side || e.pointerType === 'mouse') tool.hide();
    });
    const holds = $('[data-holds]'),
      holdNote = $('[data-hold-note]');
    holds.querySelector(`input[value="${side}"]`).checked = true;
    holdNote.hidden = !side;
    holds.addEventListener('change', () => {
      side = picked('hold');
      holdNote.hidden = !side;
      layDown();
    });
    function usePen(on) {
      if (penInUse === on) return;
      penInUse = holds.hidden = on;
      if (!on) return;
      side = 0;
      holds.querySelector('input[value="0"]').checked = true;
      holdNote.hidden = true;
      tool.hide();
      // A pen turns its own setting on, the first time.
      if (!penSeen) setWay('pen');
      penSeen = true;
    }
    // Pressing the brush button with a pen counts too, so its panel opens without the handles.
    for (const el of [canvas, brushButton]) el.addEventListener('pointerdown', (e) => e.pointerType !== 'touch' && usePen(e.pointerType === 'pen'));
    paintSurface(canvas);
    /** Put the brush on open paper, leaning toward the hand that will take it. */
    function layDown() {
      resting = { x: canvas.clientWidth / 2 - side * 30, y: headroomNow() + 40 };
      if (side) hint.classList.add('gone'); // on a phone it would lie across the handle
      showResting();
    }
    let touched = false;
    // With a panel open, a tap on the paper only closes it. Dragging still paints, from where the drag began.
    let waiting = null;
    // Two fingers that land together move and zoom the painting. A second finger that joins a stroke already
    // under way paints or turns the brush, as before.
    const TOGETHER = 350, // ms
      fingers = new Map(); // every finger on the paper, and when it landed
    let pinch = null, // the two that have hold of the painting
      lastPen = -Infinity;
    const endPinch = () => {
      pinch = null;
      zoom.drop();
    };
    /** Whether the finger that just landed makes a pinch with the one before it. If that one had started to paint, take it back. */
    function pinches(e) {
      if (fingers.size !== 2) return false;
      if (waiting && waiting.pointerType !== 'touch') return false;
      const [[id, first]] = fingers;
      if (penSeen) {
        // A hand resting beside a pen can touch in two places. It does so near a stroke, or bit by bit.
        if (e.timeStamp - lastPen < 500 || e.timeStamp - first.when > TOGETHER) return false;
      }
      if (!brushes.size) return true;
      const b = brushes.get(id);
      if (!b || brushes.size > 1 || e.timeStamp - first.when > TOGETHER || b.gone > 20) return false;
      endStroke(id);
      undo();
      if (b.held) resting = b.before;
      showResting();
      if (!side) tool.hide();
      return true;
    }
    canvas.addEventListener('pointerdown', (e) => {
      if (zoom.grabs(e) && !brushes.size) {
        canvas.setPointerCapture(e.pointerId);
        pinch = [e.pointerId];
        zoom.take([{ x: e.clientX, y: e.clientY }], { mouse: true });
        tool.hide();
        return;
      }
      if (e.button) return;
      if (e.pointerType === 'pen') {
        // The pen comes first. Whatever else is touching is the hand that holds it.
        lastPen = e.timeStamp;
        fingers.clear();
        if (pinch) endPinch();
      }
      if (e.pointerType === 'touch') {
        if (e.isPrimary) {
          fingers.clear();
          if (pinch) endPinch();
        }
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, when: e.timeStamp });
        if (pinch) return;
        if (pinches(e)) {
          canvas.setPointerCapture(e.pointerId);
          waiting = null;
          pinch = [...fingers.keys()];
          zoom.take([...fingers.values()], { slop: penSeen ? 12 : 4 });
          return;
        }
      }
      if (e.pointerType === 'touch') {
        // Most likely a palm, resting while the pen paints. Choosing to turn the brush by finger lets fingers paint again, and so does Reset.
        if (penInUse && way() !== 'turn') return;
        const first = brushes.size === 1 && [...brushes.values()][0];
        if (first?.finger && !second && way() === 'turn') {
          canvas.setPointerCapture(e.pointerId);
          second = { pointer: e.pointerId, x: e.clientX, y: e.clientY };
          return;
        }
      }
      canvas.setPointerCapture(e.pointerId);
      if (panels.some(([, panel]) => !panel.hidden) || tints.isOpen()) {
        openPanel(null);
        waiting = e;
      } else if (!waiting) touchDown(e);
    });
    function touchDown(e) {
      // The first finger down means no others are, so drop any stroke whose end never arrived.
      if (e.isPrimary) for (const id of brushes.keys()) endStroke(id);
      if (!brushes.size) remember();
      painted = damp = fresh = true;
      refresh();
      script = [];
      if (!touched) {
        touched = true;
        setTimeout(() => hint.classList.add('gone'), 1800);
      }
      const b = newBrush(picked('paint'), radiusOf(inHand()) / view.zoom, picked('tip'), BODIES[picked('body')]);
      Object.assign(b, { zoom: view.zoom, gone: 0, before: resting });
      if (way() === 'pen' && e.pointerType === 'pen') angle.lean(e, 1);
      if (way()) b.degrees = angle.degrees;
      if (e.pointerType === 'pen') b.tip = { ...b.tip, trail: 0 }; // its own point shows where the paint should be
      b.finger = e.pointerType === 'touch' && { x: e.clientX, y: e.clientY };
      b.press = b.pressed = pressure(e, 0) * 0.25;
      Object.assign(b, { time: e.timeStamp, speed: 0, vx: 0, vy: 0 });
      b.held = holding(b.tip, b.radius * b.zoom);
      const box = canvas.getBoundingClientRect();
      if (b.held && e.pointerType === 'touch') {
        // A fingertip never lands dead on the band. Close is good enough to pick the brush up without a jump.
        const hand = handFor(resting.x, resting.y, b.held),
          slip = [e.clientX - box.left - hand.x, e.clientY - box.top - hand.y];
        if (Math.hypot(...slip) <= NEAR) b.held.slip = slip;
      }
      const at = zoom.toPaper(landing(e, box, b.held));
      b.x = at.x;
      b.y = at.y;
      brushes.set(e.pointerId, b);
      dab(b, b.x, b.y);
      lastSpot = at;
      hold(e, b);
      wake();
    }
    let strokes = 0;
    canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'pen' && e.buttons) lastPen = e.timeStamp;
      const finger = fingers.get(e.pointerId);
      if (finger) Object.assign(finger, { x: e.clientX, y: e.clientY });
      if (pinch) {
        if (pinch.includes(e.pointerId)) zoom.drag(pinch.length > 1 ? pinch.map((id) => fingers.get(id)) : [{ x: e.clientX, y: e.clientY }]);
        return;
      }
      if (second?.pointer === e.pointerId) {
        const to = { x: e.clientX, y: e.clientY },
          first = [...brushes.values()][0];
        if (first?.finger) angle.twist(second, to, first.finger);
        Object.assign(second, to);
        return;
      }
      if (waiting?.pointerId === e.pointerId && Math.hypot(e.clientX - waiting.clientX, e.clientY - waiting.clientY) > 6) {
        const start = waiting;
        waiting = null;
        touchDown(start);
      }
      const b = brushes.get(e.pointerId);
      if (!b) {
        hold(e);
        return;
      }
      const all = e.getCoalescedEvents?.() ?? [];
      const box = canvas.getBoundingClientRect();
      for (const m of all.length ? all : [e]) {
        const { x, y } = zoom.toPaper(landing(m, box, b.held));
        if (e.pointerType === 'pen' && b.degrees !== null && way() === 'pen') angle.lean(m);
        const far = Math.hypot(x - b.x, y - b.y) * b.zoom; // on screen, so a stroke feels the same however far in you are
        if (far < 2) continue;
        b.gone += far;
        const ms = Math.max(1, m.timeStamp - b.time);
        b.time = m.timeStamp;
        b.speed = b.speed ? b.speed + (far / ms - b.speed) * 0.25 : far / ms;
        b.vx += ((x - b.x) / ms - b.vx) * 0.4;
        b.vy += ((y - b.y) / ms - b.vy) * 0.4;
        b.press = pressure(m, b.speed);
        if (b.finger) b.finger = { x: m.clientX, y: m.clientY };
        b.x = x;
        b.y = y;
        b.moved = true;
        dab(b, b.x, b.y);
      }
      lastSpot = { x: b.x, y: b.y };
      hold(e, b);
      wake();
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
      canvas.addEventListener(t, (e) => {
        fingers.delete(e.pointerId);
        if (e.pointerType === 'pen') lastPen = e.timeStamp;
        if (pinch?.includes(e.pointerId)) {
          endPinch();
          for (const left of fingers.values()) left.when = Infinity; // it can be joined again at any time
        }
        if (waiting?.pointerId === e.pointerId) waiting = null;
        if (second?.pointer === e.pointerId) second = null;
        if (t === 'pointerup') liftOff(brushes.get(e.pointerId), e);
        const b = endStroke(e.pointerId);
        if (!b) return;
        if (++strokes === NUDGE) say('Happy with it? Press Finish & share to save it or show someone.');
        changed();
        if (e.pointerType !== 'mouse' && !b.held) tool.hide();
      });
    // Over the paper, the scroll wheel turns the brush while it paints. Zoomed in, it moves around the painting.
    // Otherwise it scrolls the page as usual.
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (way() !== 'turn' || !brushes.size || e.ctrlKey) return zoom.wheel(e);
        e.preventDefault();
        angle.wheel(e);
      },
      { passive: false },
    );
    /** Long hair catches up with the hand, and a pointed brush comes off the paper in a taper. */
    function liftOff(b, e) {
      if (!b?.at || (!b.tip.trail && !b.tip.pointed)) return;
      const { x, y, vx, vy, speed } = b;
      b.tip = { ...b.tip, trail: 0 };
      if (!speed) {
        // A press without a stroke leaves the print of the brush.
        b.pressed = pressure(e, 0) || 0.7;
        press(b, ...b.at, b.dir, 0);
      } else if (e.timeStamp - b.time < 80 && speed > 0.08) {
        const long = Math.min(34, 8 + speed * 22) / b.zoom,
          fast = Math.hypot(vx, vy) || 1;
        for (let i = 1; i <= 10; i++) {
          b.press = b.pressed = b.pressed * (1 - i / 10) ** 0.35;
          dab(b, x + ((vx / fast) * long * i) / 10, y + ((vy / fast) * long * i) / 10);
        }
      } else dab(b, x, y);
    }
    function endStroke(id) {
      const b = brushes.get(id);
      brushes.delete(id);
      if (b?.skin) {
        free(b.skin.now);
        free(b.skin.next);
      }
      return b;
    }

    function undo() {
      const s = history.pop();
      if (!s) return;
      sweep.end();
      run('copy', wet.now, { src: s.wet, off: [0, 0] });
      run('copy', dry.now, { src: s.dry, off: [0, 0] });
      free(s.wet);
      free(s.dry);
      painted = s.painted;
      damp = s.damp;
      work = s.work;
      fresh = true;
      if (s.swap) {
        // The canvas belongs with the setup. On its own, its color isn't something undo changes.
        useSetup(s.setup, s.regular);
        pickGround(s.ground.name);
        hint.classList.add('gone');
      }
      if (page !== s.page) {
        page = s.page;
        showMixes();
        showPicture();
        printPage();
      }
      refresh();
      undoButton.disabled = !history.length;
      show();
      wake();
    }
    undoButton.addEventListener('click', undo);
    addEventListener('keydown', (e) => {
      if (visible && !finished.open && !camera.open && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (mixing()) mini?.undo();
        else undo();
      }
    });
    // Takes the paint off. A drawing stays, ready to color again.
    function wipe() {
      painted = damp = false;
      for (const l of [wet.now, dry.now]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    }
    clearButton.addEventListener('click', () => {
      script = [];
      remember();
      show();
      const pull = sweep.ready('clear');
      wipe();
      work = { id: '' }; // what comes next is another painting, so saving it leaves this one alone
      refresh();
      show();
      pull();
      openPanel(null);
      sayWithUndo('Cleared.');
    });

    // ---- Starter drawings: an outline printed on the paper, to color in ----
    let page = null, // the drawing on the sheet and where it sits, or null for blank paper
      painted = false,
      damp = false, // whether there is wet paint to dry
      work = { id: '' }, // this painting, and its id if it has been saved to the visitor's player
      fresh = false, // whether it has changed since
      lines = true, // whether the drawing's outline is showing
      choice = 0;
    // Offer only the controls that would do something.
    function refresh() {
      const label = lines ? 'Hide lines' : 'Show lines';
      for (const b of [linesButton, finishedLines]) {
        b.textContent = label;
      }
      // In the paint box it keeps its place, or the buttons after it would slide under the pointer.
      linesButton.disabled = finishedLines.hidden = !page;
      finishButton.disabled = !page && !painted;
      dryButton.disabled = !damp;
      saver?.refresh();
      changed();
    }
    // How far the site header hangs over the top of the sheet.
    const headerDepth = () => {
      const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
      return Math.max(0, header - root.getBoundingClientRect().top);
    };
    /** The same for the painting, which can lie clear of it. */
    const headroomNow = () => Math.max(0, headerDepth() - canvas.offsetTop);
    // Fit the part of the drawing that matters between the site header and the paint box.
    // The scenery around it runs on to the edges of the sheet.
    function place(p) {
      const [x, y, w, h] = p.frame,
        cw = canvas.clientWidth,
        ch = canvas.clientHeight;
      const top = headroomNow() + 8;
      const below = root.clientHeight - canvas.offsetTop - ch;
      const bottom = ch - Math.max(0, tray.getBoundingClientRect().height + (p.framed ? 52 : 28) - below); // edges stay clear of the box's tab
      p.zoom = Math.min(cw / w, Math.max(bottom - top, ch * 0.4) / h);
      p.x = cw / 2 - (x + w / 2) * p.zoom;
      p.y = (top + bottom) / 2 - (y + h / 2) * p.zoom;
    }
    /** Draw the outline into a texture, as it looks in a view of the painting. */
    function drawLines(into, { zoom, x: left, y: top }) {
      const sheet = document.createElement('canvas');
      sheet.width = page ? canvas.width : 1;
      sheet.height = page ? canvas.height : 1;
      const c = sheet.getContext('2d');
      c.fillStyle = '#fff';
      c.fillRect(0, 0, sheet.width, sheet.height);
      if (page) {
        const k = (canvas.width / canvas.clientWidth) * zoom,
          [x, y, w, h] = page.drawn;
        c.setTransform(k * page.zoom, 0, 0, k * page.zoom, k * (page.x - left), k * (page.y - top));
        c.drawImage(page.img, x, y, w, h);
        // On very wide sheets, carry the scenery on by mirroring it at each side.
        for (const side of page.photo || page.framed ? [] : [x, x + w]) {
          c.save();
          c.translate(2 * side, 0);
          c.scale(-1, 1);
          c.drawImage(page.img, x, y, w, h);
          c.restore();
        }
      }
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, into);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    }
    /** Zoomed in, draw the lines on show again at full sharpness. */
    function printDetail() {
      crisp = page && view.zoom > 1 ? { ...view } : null;
      if (crisp) drawLines(detail, crisp);
    }
    function printPage() {
      headroom = headroomNow();
      drawLines(outline, { zoom: 1, x: 0, y: 0 });
      printDetail();
      canvas.setAttribute('aria-label', page ? `${page.alt}, in outline. Drag to paint.` : 'Paper to paint on. Drag to paint.');
      for (const b of [...starters, ...works.children]) b.setAttribute('aria-pressed', String((b.dataset.src ?? '') === (page?.src ?? '')));
      photoButton.setAttribute('aria-pressed', String(page?.src === 'photo'));
      selfieButton.setAttribute('aria-pressed', String(page?.src === 'selfie'));
    }
    function openPanel(button) {
      tints.close();
      if (mixing() && button !== mixButton) mixPanel.style.setProperty('--from', `${mixPanel.parentElement.clientHeight - mixPanel.offsetTop - mixPanel.offsetHeight}px`);
      for (const [b, panel] of panels) {
        panel.hidden = b !== button;
        b.setAttribute('aria-expanded', String(b === button));
      }
      hint.hidden = !!button || tray.inert;
      shelf.classList.toggle('mixing', mixing());
      countParts();
      if (mixing()) startMixer();
      if (button === keepButton) startSaver();
    }
    for (const [b, panel] of panels) b.addEventListener('click', () => openPanel(panel.hidden ? b : null));
    for (const [b, panel] of panels)
      panel.querySelector('[data-close]').addEventListener('click', () => {
        openPanel(null);
        b.focus({ preventScroll: true });
      });
    // So does pressing anywhere else on the page.
    addEventListener('pointerdown', (e) => {
      if (!root.contains(e.target)) openPanel(null);
    });
    root.addEventListener('keydown', (e) => {
      const open = panels.find(([, panel]) => !panel.hidden);
      if (e.key !== 'Escape' || !open) return;
      openPanel(null);
      open[0].focus();
    });
    // Slide the paint box off the bottom edge, or back.
    const tab = $('[data-tab]');
    tab.addEventListener('click', () => {
      const away = !tray.inert;
      tray.inert = away;
      $('[data-box]').classList.toggle('away', away);
      tab.setAttribute('aria-expanded', String(!away));
      loadBrush();
      openPanel(null);
      showResting();
    });
    // Colors saved in the paint mixer join the end of the paint box.
    const shelf = $('[data-colors]');
    const [mixButton, mixPanel] = panels[4],
      mixLink = $('[data-mix-link]'); // to the full mixer
    let shown = [], // the colors on the shelf after the tubes
      unkept = []; // tints this browser refused to store
    // A setup shows only the painter's colors, and what the visitor mixes while using it.
    // older: the codes of the visitor's other mixes, which stay out of sight. made: the ones that belong, by setup.
    let older = [],
      made = {};
    const codes = () => [...unkept, ...readMixes()].map(({ code }) => code);
    /** With a painter's paints out, name them, and draw a line around the colors mixed for this picture. The sample of the picture has a matching one. */
    function markSets(ready) {
      for (const old of shelf.querySelectorAll('.set, .mixed')) old.remove();
      mixButton.style.gridArea = '';
      const theirs = setup && !regular,
        columns = theirs ? Math.max(9, tubes.length) : 9; // the painter's own paints stay in one row
      shelf.style.setProperty('--columns', columns);
      if (!theirs) return;
      const swatches = [...shelf.querySelectorAll('label')],
        mark = (className, area) => {
          const el = document.createElement('span');
          el.className = className;
          el.ariaHidden = 'true'; // each color says what it is
          el.style.gridArea = area;
          return el;
        };
      const name = mark('set', '1 / 1 / auto / -1');
      name.textContent = `${setup.whose} paints`;
      swatches[0].before(name);
      if (ready) swatches[tubes.length].before(mark('mixed', `3 / 1 / auto / span ${ready}`));
      const spot = (i) => `${Math.floor(i / columns) + 3} / ${(i % columns) + 1}`;
      swatches.forEach((swatch, i) => (swatch.style.gridArea = i < tubes.length ? `2 / ${i + 1}` : spot(i - tubes.length)));
      const after = swatches.length - tubes.length,
        left = columns - (after % columns),
        room = left < 4 ? 1 : left < columns ? 4 : 9;
      mixButton.dataset.room = { 1: 'none', 4: 'some', 9: 'plenty' }[room];
      mixButton.style.gridArea = `${spot(after)} / auto / span ${room}`;
    }
    /** want: the recipe or hex to put on the brush. Without it, the color on the brush stays there. */
    function showMixes(want) {
      const onBrush = shown[picked('paint') - tubes.length],
        before = colors[picked('paint')];
      let mixes = [...unkept, ...readMixes()];
      // A link from the mixer names the mix to start with, which can be an old one.
      const asked = mixes.find(({ code }) => location.hash === `#paint=${code}`);
      if (setup && !regular) {
        older = older.filter((code) => code !== asked?.code && code !== want);
        mixes = mixes.filter(({ code }) => !older.includes(code));
      }
      const wanted = want ? ({ code, hex }) => code === want || hex === want : (mix) => mix === asked;
      // A photo's own colors come first. Then tints of them and the visitor's mixes, as many as fit,
      // starting with the ones that have to be there: the one to pick, and the one in use.
      const photo = page?.photo ?? [],
        own = photo.slice(0, PHOTO_COLORS).map((hex, i) => ({ hex, title: `From your photo, color ${i + 1}` })),
        ready = (!regular && page?.mixes) || [], // a painting's colors, mixed from the painter's own paints
        rest = [...photo.slice(PHOTO_COLORS).map((hex) => ({ hex, title: 'Tint of a photo color' })), ...mixes],
        inUse = onBrush && rest.find(({ code, hex }) => code === onBrush.code && hex === onBrush.hex);
      shown = [...own, ...ready, ...[...new Set([rest.find(wanted), inUse, ...rest])].filter(Boolean)
        .filter(({ code }) => !code || !ready.some((mix) => mix.code === code))
        .slice(0, MIXES)];
      for (const old of shelf.querySelectorAll('.mix, .from-photo')) old.remove();
      colors = [...tubes.map(([, hex]) => hex), ...shown.map(({ hex }) => hex)];
      pigments = colors.map(toPigment);
      shown.forEach(({ hex, code, name, title }, i) => {
        const label = shelf.querySelector('label').cloneNode(true);
        const input = label.querySelector('input');
        label.classList.remove('no-tints');
        label.classList.add(title && !code ? 'from-photo' : 'mix');
        label.title = title ?? `Your mix: ${name}`;
        input.value = tubes.length + i;
        input.ariaLabel = label.title;
        input.checked = false;
        label.querySelector('i').style.background = hex;
        mixButton.before(label);
      });
      const inRow = (tubes.length + shown.length) % 9;
      mixButton.dataset.room = inRow > 5 ? 'none' : inRow ? 'some' : 'plenty';
      markSets(ready.length);
      const found = shown.findIndex(wanted);
      const pick = found < 0 ? Math.max(0, colors.indexOf(want ?? before)) : tubes.length + found;
      shelf.querySelector(`input[value="${pick}"]`).checked = true;
      loadBrush();
      countParts();
      showResting();
    }
    /** What a color in the paint box is: a tube, a mix with a recipe, or neither. */
    function colorAt(input) {
      const i = +input.value,
        mix = shown[i - tubes.length];
      return { hex: colors[i], tube: i < tubes.length ? tubes[i][0] : null, code: mix?.code, short: mix?.short, white: tubes.find(([name]) => name.endsWith(' white'))?.[0] };
    }

    // ---- The small mixer ----
    // While it is open, pressing a paint adds a part of it to the board instead of loading the brush.
    let mini = null,
      loading = null;
    function mixing() {
      return !mixPanel.hidden;
    }
    function startMixer() {
      // Its code is only fetched once someone wants to mix.
      loading ??= import('./mini-mixer.js')
        .then(({ mountMiniMixer }) => {
          mini = mountMiniMixer({ panel: mixPanel, use: useMix, changed: countParts });
        })
        .catch(() => {
          loading = null;
          $('[data-mini-say]').textContent = "The mixer didn't load. Close it and try again.";
        });
      return loading;
    }
    /** Show on each paint how many parts of it are on the board. */
    function countParts() {
      for (const label of shelf.querySelectorAll('label')) {
        const input = label.querySelector('input'),
          count = (mixing() && mini?.count(colorAt(input))) || 0;
        if (count) label.dataset.parts = count;
        else delete label.dataset.parts;
        if (mixing()) input.setAttribute('aria-description', count ? `${count} on the board. Press Space to add a part` : 'Press Space to add a part');
        else input.setAttribute('aria-description', 'Press Enter for tints');
      }
    }
    async function addPart(input) {
      await startMixer();
      const refused = mini?.add(colorAt(input));
      if (refused) $('[data-mini-say]').textContent = refused;
    }
    function useMix(mix) {
      keepMix(mix);
      openPanel(null);
      linkDone();
      showMixes(mix.code);
      changed();
      const input = chosen('paint');
      input.closest('label').classList.add('fresh');
      input.focus({ preventScroll: true });
      say('Added to your palette, and on your brush.');
    }
    const paintUnder = (e) => mixing() && e.target.closest?.('label')?.querySelector('input[name="paint"]');
    // These run before anything else on the paint box hears of the press, so it neither loads the brush nor opens tints.
    for (const type of ['pointerdown', 'contextmenu'])
      shelf.addEventListener(type, (e) => {
        if (!paintUnder(e)) return;
        e.stopPropagation();
        if (type === 'contextmenu') e.preventDefault();
      }, true);
    shelf.addEventListener('click', (e) => {
      const input = paintUnder(e);
      if (!input) return;
      e.preventDefault();
      e.stopPropagation();
      addPart(input);
    }, true);
    // Arrow keys would pick each color they pass, which here would add it too. So they only move along.
    shelf.addEventListener('keydown', (e) => {
      const input = paintUnder(e);
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!input || (!step && e.key !== 'Enter')) return;
      e.preventDefault();
      e.stopPropagation();
      if (!step) return e.repeat || addPart(input);
      const all = [...shelf.querySelectorAll('input[name="paint"]')];
      all.at((all.indexOf(input) + step) % all.length).focus();
    }, true);

    showMixes();
    onMixes(showMixes);
    addEventListener('hashchange', () => showMixes());
    const tints = mountTints({
      root,
      shelf,
      say,
      opening: () => {
        openPanel(null);
        hint.classList.add('gone'); // the strip would cover part of it
      },
      colorAt,
      pick: addTint,
    });
    // A mix that came in by link has had its turn.
    function linkDone() {
      if (location.hash.startsWith('#paint=')) window.history.replaceState(window.history.state, '', location.pathname + location.search);
    }
    /** Save a mix with the visitor's others, the ones the full mixer lists too. */
    function keepMix(mix) {
      const others = (list) => list.filter(({ code }) => code !== mix.code);
      writeMixes([mix, ...others(readMixes())]);
      unkept = others(unkept);
      if (!readMixes().some(({ code }) => code === mix.code)) unkept.unshift(mix);
    }
    // A tint joins the paint box and goes on the brush.
    function addTint({ hex, code, name, white, of }) {
      if (code) keepMix({ code, hex, name });
      else {
        // A photo color has no recipe, so its tints stay with the picture, newest first.
        const [own, extra] = [page.photo.slice(0, PHOTO_COLORS), page.photo.slice(PHOTO_COLORS)];
        page.photo = [...own, ...[hex, ...extra.filter((old) => old !== hex)].slice(0, MIXES)];
      }
      linkDone();
      showMixes(code ?? hex);
      changed();
      const input = chosen('paint');
      input.closest('label').classList.add('fresh');
      say(`On your brush: ${of} with ${white} ${white === 1 ? 'part' : 'parts'} white.`);
      return input;
    }
    shelf.addEventListener('change', (e) => {
      loadBrush(e.target);
      showResting();
      // People wouldn't guess that a color has tints, so show them. An open panel would be in the way.
      if (panels.every(([, panel]) => panel.hidden)) tints.peekAt(e.target);
    });
    addEventListener('pageshow', (e) => e.persisted && showMixes());
    // The full mixer is another page, so put the painting away before leaving for it. What is on the small board goes along.
    let leaveAnyway = false;
    mixLink.addEventListener('click', async (e) => {
      const theirs = setup && !regular && `palette=${setup.id}`,
        mix = mini?.code() && `mix=${mini.code()}`,
        hash = [theirs, mix].filter(Boolean).join('&');
      mixLink.href = plainMix + (hash && `#${hash}`);
      if (!e.metaKey && !e.ctrlKey && !e.shiftKey) keepHold(side);
      if (e.metaKey || e.ctrlKey || e.shiftKey || leaveAnyway || (!touched && !page)) return;
      e.preventDefault();
      if (await keep()) location.href = mixLink.href;
      else {
        leaveAnyway = true;
        say("This browser can't keep your painting while you're away. Save it with Finish & share first, or press again to go.", true);
      }
    });

    // The brush button wears the brush it will paint with, and the color that is on it.
    /** from: the paint it was just dipped in, or nothing if the color came about some other way. */
    function loadBrush(from) {
      const hex = colors[picked('paint')],
        was = brushButton.style.getPropertyValue('--load');
      $('[data-loaded]').style.background = hex;
      if (hex === was) return;
      brushButton.style.setProperty('--load', hex);
      if (!from || !was || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      from.nextElementSibling?.animate({ translate: ['0 0', '0 3px', '0 0'] }, { duration: 160, easing: 'ease-out' });
      // The new color climbs the hair from its tip, over the old one.
      const hair = $('[data-brush-tip] [fill="currentColor"]');
      if (!hair) return;
      hair.parentNode.querySelector('.old')?.remove();
      const old = hair.cloneNode();
      old.classList.add('old');
      old.style.color = was;
      hair.before(old);
      const climb = hair.animate({ clipPath: ['inset(100% -2px -2px)', 'inset(-2px)'] }, { duration: 220, easing: 'ease-out' });
      climb.finished.then(() => old.remove(), () => {});
    }
    function showBrush() {
      const tip = chosen('tip'),
        size = chosen('size'),
        body = BODIES[picked('body')];
      $('[data-body-note]').textContent = body.note;
      const [page, words] = inHand().about;
      $('[data-tip-name]').textContent = tip.ariaLabel;
      $('[data-tip-note]').textContent = words;
      $('[data-tip-link]').hidden = !page;
      if (page) $('[data-tip-link]').href = `/experiments/brush-explorer/#brush=${page}`;
      showWay();
      $('[data-brush-tip]').replaceChildren(tip.nextElementSibling.firstElementChild.cloneNode(true));
      $('[data-brush-size]').style.cssText = size.nextElementSibling.style.cssText;
      brushButton.setAttribute('aria-label', `Brush: ${tip.ariaLabel}, ${size.ariaLabel}, ${body.name.toLowerCase()} paint`);
      showResting();
    }
    panels[1][1].addEventListener('change', () => {
      showBrush();
      changed(); // the brush and paint come back with the painting
    });
    showBrush(); // browsers can restore an earlier choice on reload

    // ---- The canvas: its color shows wherever the paint is thin or missing, so it can change at any time ----
    function showGround() {
      const input = chosen('ground');
      ground = GROUNDS[+input.value];
      root.dataset.canvas = fixed ? 'light' : ground.chalk ? 'dark' : ground.warm ? 'warm' : 'light'; // the site header lies over it
      $('[data-ground-now]').style.setProperty('--ground', ground.hex);
      panels[2][0].setAttribute('aria-label', `Canvas color: ${ground.name}`);
      show();
    }
    panels[2][1].addEventListener('change', () => {
      touched = fresh = true; // from here on there is something to keep
      hint.classList.add('gone');
      showGround();
      changed();
    });

    // ---- A painter's setup: their paints, brushes and canvas, and drawings of their paintings ----
    // The setups come from src/lib/setups.ts. A link picks one: #setup=van-gogh&drawing=sunflowers
    const setupBar = $('[data-setup]'),
      paintsButton = $('[data-paints-swap]'),
      setupBrushes = $('[data-setup-brushes]'),
      pictureButton = $('[data-picture-toggle]'),
      reference = $('[data-reference]'),
      ownLabels = [...shelf.querySelectorAll('label')],
      plainMix = mixLink.getAttribute('href');
    function button(words, press) {
      const b = document.createElement('button');
      b.type = 'button';
      b.append(words);
      b.addEventListener('click', press);
      return b;
    }
    const pickGround = (name) => {
      $(`input[name="ground"][value="${Math.max(0, GROUNDS.findIndex((g) => g.name === name))}"]`).checked = true;
      showGround();
    };
    /** Lay out a setup's things, with the regular paints if asked, or put them all away. The paper and its paint stay as they are. */
    function useSetup(next, withRegular = false) {
      if (next === setup && withRegular === regular) return;
      if (setup && !regular) made[setup.id] = codes().filter((code) => !older.includes(code));
      setup = next;
      regular = withRegular;
      const theirs = setup && !regular;
      if (theirs) older = codes().filter((code) => !made[setup.id]?.includes(code));
      setupBar.hidden = setupBrushes.hidden = !setup;
      mini?.wipe(true); // it may hold paints that are being put away
      for (const input of root.querySelectorAll('[data-setup-ground]')) input.closest('label').hidden = !input.dataset.setupGround.split(' ').includes(setup?.id);
      // The tubes.
      tubes = theirs ? setup.paints : PAINTS;
      for (const label of shelf.querySelectorAll('label')) label.remove();
      const labels = !theirs
        ? ownLabels
        : tubes.map(([name, hex], i) => {
            const label = ownLabels[0].cloneNode(true),
              input = label.querySelector('input');
            label.title = input.ariaLabel = name;
            label.classList.toggle('no-tints', name.endsWith(' white'));
            input.value = i;
            input.checked = false;
            label.querySelector('i').style.background = hex;
            return label;
          });
      mixButton.before(...labels);
      shown = [];
      colors = tubes.map(([, hex]) => hex);
      labels[theirs ? 1 : PAINTS.findIndex(([name]) => name === FIRST_PAINT)].querySelector('input').checked = true;
      showMixes();
      works.hidden = !setup;
      works.replaceChildren();
      if (!setup) return;
      $('[data-setup-name]').textContent = `${setup.whose} setup`;
      $('[data-setup-name]').href = setup.page;
      paintsButton.textContent = regular ? `${setup.whose} paints` : 'Regular paints';
      works.append(
        ...setup.drawings.map((work) => {
          const thumb = document.createElement('img');
          thumb.src = work.thumb;
          thumb.alt = '';
          const b = button(thumb, () => pickDrawing(framed(work)));
          b.dataset.src = work.src;
          b.append(work.name);
          return b;
        }),
      );
      $('[data-setup-brushes-row]').replaceChildren(
        ...setup.brushes.map((brush) => button(brush.name, () => takeBrush(brush))),
      );
    }
    /** One of the painter's pictures, as a drawing with edges like a stretched canvas. */
    const framed = ({ src, alt, name, details, picture, mixes, size: [w, h] }) => ({
      src,
      alt,
      name,
      details,
      picture,
      mixes,
      framed: true,
      frame: [0, 0, w, h],
      drawn: [0, 0, w, h],
    });
    const pickBody = (body) => {
      $(`input[name="body"][value="${BODIES.findIndex(({ name }) => name === body)}"]`).checked = true;
    };
    function takeBrush({ tip, width, body }) {
      const radius = (width / 2) * (page?.zoom ?? 0.5) * view.zoom, // these brushes are all of regular size
        size = SIZES.reduce((best, r, i) => (Math.abs(r - radius) < Math.abs(SIZES[best] - radius) ? i : best), 0);
      $(`input[name="tip"][value="${TIPS.findIndex(([name]) => name === tip)}"]`).checked = true;
      $(`input[name="size"][value="${size}"]`).checked = true;
      pickBody(body);
      showBrush();
    }
    /** Put the brush back to how it was when the page, or the painter's setup, opened. The color and the painting stay. */
    $('[data-brush-reset]').addEventListener('click', () => {
      usePen(false);
      penSeen = false; // the next touch of a pen counts as the first
      setWay('hold');
      angle.turnTo(FIRST_ANGLE);
      const tip = $('input[name="hold"][value="0"]');
      tip.checked = true;
      tip.dispatchEvent(new Event('change', { bubbles: true }));
      if (setup) takeBrush(setup.brushes[0]);
      else {
        $('input[name="tip"][value="0"]').checked = true;
        $(`input[name="size"][value="${SIZES.indexOf(FIRST_SIZE)}"]`).checked = true;
        pickBody(FIRST_BODY);
        showBrush();
      }
      changed();
      say('The brush is back to how it started.');
    });
    // The painting itself, small, to look at while you work.
    const besidePage = () => {
      reference.hidden = false; // so it has a width
      return !!page && page.x > reference.offsetLeft + reference.offsetWidth + 12;
    };
    /** Unless told otherwise, it is out only where it fits beside the canvas. */
    function showPicture(open = besidePage()) {
      pictureButton.hidden = !page?.picture;
      reference.hidden = !page?.picture || !open;
      pictureButton.setAttribute('aria-expanded', String(!reference.hidden));
      pictureButton.textContent = reference.hidden ? 'See the painting' : 'Hide the painting';
      if (!page?.picture) return;
      reference.querySelector('img').src = page.picture;
      reference.querySelector('img').alt = `${page.name}: ${page.alt}`;
      reference.querySelector('figcaption').textContent = `${page.name}, ${page.details}`;
    }
    pictureButton.addEventListener('click', () => showPicture(reference.hidden));
    // Swap the painter's colors for the regular ones, or back. Everything else stays as it is.
    const lastColor = {}; // what was on the brush, for each
    paintsButton.addEventListener('click', () => {
      lastColor[regular] = colors[picked('paint')];
      tints.close();
      linkDone();
      useSetup(setup, !regular);
      if (colors.includes(lastColor[regular])) showMixes(lastColor[regular]);
      changed();
      say(regular ? 'The regular paints are out.' : `${setup.whose} paints are out.`);
    });
    /** Open the setup a link asks for. Resolves to whether there was one. */
    async function setupFromLink() {
      const [, id, drawing] = /^#setup=([a-z-]+)(?:&drawing=([a-z-]+))?$/.exec(location.hash) ?? [],
        next = setups.find((one) => one.id === id);
      if (!next) return false;
      // Its turn is over once it is laid out, or a reload would start the painting again.
      window.history.replaceState(window.history.state, '', location.pathname + location.search);
      await layOut(next, drawing);
      return true;
    }
    /** Bring out a painter's things with one of their pictures, or a bare canvas for 'blank'. */
    async function layOut(next, drawing) {
      const before = touched && (painted || page);
      if (before) remember(true);
      useSetup(next);
      pickGround(next.ground);
      const work = next.drawings.find((one) => one.id === drawing) ?? next.drawings[0];
      if (!(await pickDrawing(drawing === 'blank' ? null : framed(work), before))) return;
      takeBrush(next.brushes[0]);
      touched = true;
      if (before) say('Press Undo to go back to your last painting.');
      else {
        forgetHistory();
      }
    }
    addEventListener('hashchange', setupFromLink);
    for (const b of root.querySelectorAll('[data-artist]'))
      b.addEventListener('click', () => {
        const next = setups.find(({ id }) => id === b.dataset.artist);
        layOut(next, b.dataset.work);
      });

    const starter = ({ dataset: { src, alt, frame, name } }) => ({ src, alt, name, frame: frame.split(' ').map(Number), drawn: DRAWN });
    for (const b of starters)
      b.addEventListener('click', () => {
        pickDrawing(b.dataset.src && starter(b));
      });
    /** Fetch a drawing and put it on the paper, or clear the paper if there isn't one. Resolves to whether it worked. */
    async function pickDrawing(drawing, remembered) {
      const mine = ++choice;
      let img = null;
      if (drawing) {
        img = new Image();
        img.src = drawing.src;
        const loaded = await img.decode().then(
          () => true,
          () => false,
        );
        if (mine !== choice) return false; // another one was picked while this loaded
        if (!loaded) {
          openPanel(null);
          say("That drawing didn't load. Try it again.", true);
          return false;
        }
      }
      turnTo(drawing && { img, ...drawing }, remembered);
      return true;
    }
    function turnTo(next, remembered) {
      script = [];
      // Undo brings back the old drawing and the paint that was on it.
      // With the regular paints out, a picture that isn't the painter's puts the rest of the setup away too.
      const leaving = regular && !next?.framed;
      if (!remembered) remember(leaving);
      if (leaving) {
        useSetup(null);
        if (ground.setups) pickGround(GROUNDS[0].name);
      }
      page = next;
      work = { id: '' };
      fresh = !!next;
      zoom.set({ zoom: 1, x: 0, y: 0 });
      lastSpot = null;
      lines = true;
      if (page) hint.classList.add('gone');
      wipe();
      showMixes(); // a photo brings its own colors
      refresh();
      if (page) place(page); // after those, which can change the paint box's height
      showPicture();
      printPage();
      show();
      const from = panels.find(([, panel]) => panel.contains(document.activeElement));
      openPanel(null);
      from?.[0].focus({ preventScroll: true });
    }
    // Your own photo, as a light sketch. It is read here in the browser and never uploaded.
    async function sketch(file, kind) {
      const mine = ++choice;
      openPanel(null);
      say(`Sketching your ${kind}.`, true);
      await new Promise((done) => setTimeout(done, 60)); // let that message show before the heavy work
      try {
        const { sheet, colors: found } = await sketchPhoto(file, { portrait: kind === 'selfie' });
        if (mine !== choice) return;
        const { width: w, height: h } = sheet;
        turnTo({ img: sheet, src: kind, photo: found, alt: `A sketch of your ${kind}`, name: kind, frame: [-w * 0.015, 0, w * 1.03, h], drawn: [0, 0, w, h] });
        say(`Your ${kind}'s main colors are in the paint box.`);
      } catch {
        if (mine === choice) say("This browser can't open that file. Try a JPEG or PNG.", true);
      }
    }
    let kind = 'photo';
    photoButton.addEventListener('click', () => {
      kind = 'photo';
      photoInput.removeAttribute('capture');
      photoInput.click();
    });
    photoInput.addEventListener('change', () => {
      const file = photoInput.files[0];
      photoInput.value = ''; // so the same photo can be picked again
      if (file) sketch(file, kind);
    });

    // A selfie works the same way, from a live view of the camera. Nothing is recorded or sent.
    const viewfinder = $('[data-viewfinder]'),
      snapButton = $('[data-snap]'),
      count = $('[data-count]'),
      cameraStatus = $('[data-camera-status]');
    let stream = null,
      sitting = 0; // goes up when the camera opens or closes, so late answers can tell they are stale
    const stop = (s) => s?.getTracks().forEach((track) => track.stop());
    selfieButton.addEventListener('click', async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        // Browsers inside other apps may only offer the phone's own camera screen.
        kind = 'selfie';
        photoInput.setAttribute('capture', 'user');
        photoInput.click();
        return;
      }
      const mine = ++sitting;
      openPanel(null);
      snapButton.disabled = true;
      cameraStatus.textContent = 'Your browser may ask to use the camera.';
      camera.showModal();
      try {
        const got = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        });
        if (mine !== sitting) return stop(got);
        stream = got;
        viewfinder.srcObject = got;
        await viewfinder.play();
        if (mine !== sitting) return;
        snapButton.disabled = false;
        snapButton.focus();
        cameraStatus.textContent = 'Plain backgrounds and good light work best. The picture stays on this device.';
      } catch (e) {
        if (mine !== sitting) return;
        cameraStatus.textContent =
          e.name === 'NotAllowedError'
            ? 'The camera is blocked for this site. Allow it in your browser settings, or choose a photo.'
            : "The camera didn't start. You can choose a photo instead.";
      }
    });
    snapButton.addEventListener('click', async () => {
      const mine = sitting;
      snapButton.disabled = true;
      cameraStatus.textContent = 'Look at the camera.';
      for (const n of [3, 2, 1]) {
        count.textContent = n;
        await new Promise((done) => setTimeout(done, 1000));
        if (mine !== sitting) return;
      }
      // Keep the square that was on show, the same way round.
      const { videoWidth: w, videoHeight: h } = viewfinder,
        side = Math.min(w, h),
        still = document.createElement('canvas');
      still.width = still.height = side;
      const c = still.getContext('2d');
      c.translate(side, 0);
      c.scale(-1, 1);
      c.drawImage(viewfinder, (w - side) / 2, (h - side) / 2, side, side, 0, 0, side, side);
      camera.close();
      still.toBlob((blob) => sketch(blob, 'selfie'), 'image/jpeg', 0.95);
    });
    camera.addEventListener('close', () => {
      sitting++;
      stop(stream);
      stream = viewfinder.srcObject = null;
      count.textContent = '';
    });
    $('[data-camera-back]').addEventListener('click', () => camera.close());
    $('[data-use-photo]').addEventListener('click', () => {
      camera.close();
      photoButton.click();
    });

    linesButton.addEventListener('click', () => {
      lines = !lines;
      refresh();
      show();
    });

    dryButton.addEventListener('click', () => {
      // Let the opening strokes land first.
      for (const next of script) if (next) dab(...next);
      script = [];
      remember();
      show();
      const pass = sweep.ready('dry');
      run('dry', dry.next);
      swap(dry);
      gl.bindFramebuffer(gl.FRAMEBUFFER, wet.now.fbo);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      damp = false;
      fresh = true;
      refresh();
      show();
      pass();
      say('Dry. New paint goes on top without mixing.');
    });

    // ---- The finished painting: on its own, to save, print or share ----
    // The picture is made and kept in the browser. Nothing is uploaded.
    let file = null,
      fileURL = '',
      take = 0;
    const saveLink = $('[data-save]'),
      printButton = $('[data-print]'),
      shareButton = $('[data-share]'),
      copyButton = $('[data-copy]'),
      post = $('[data-post]'),
      placeButtons = [...root.querySelectorAll('[data-place]')],
      status = $('[data-status]'),
      picture = $('[data-picture]'),
      stamp = $('[data-stamp]'),
      stampButton = $('[data-stamp-toggle]');
    // The site's mark goes in the corner of the picture, unless it is asked to stay off.
    let stamped = true,
      mark = null;
    /** Where the mark goes on a picture of this size. */
    function markAt(w, h) {
      const tall = Math.max(24, Math.min(w, h) * 0.07),
        wide = (tall * mark.width) / mark.height,
        gap = tall * 0.45;
      return { x: w - gap - wide, y: h - gap - tall, wide, tall };
    }
    async function sign(copy) {
      if (!mark) {
        const img = new Image();
        img.src = stamp.src;
        await img.decode().then(() => (mark = img), () => {});
      }
      if (!mark) return;
      const { x, y, wide, tall } = markAt(copy.width, copy.height),
        c = copy.getContext('2d');
      c.save();
      c.translate(x + wide / 2, y + tall / 2);
      c.rotate((-2 * Math.PI) / 180);
      // A thin light edge keeps it clear of orange or dark paint.
      c.shadowColor = 'rgb(255 255 255 / 0.9)';
      c.shadowBlur = tall * 0.08;
      for (let i = 0; i < 3; i++) c.drawImage(mark, -wide / 2, -tall / 2, wide, tall);
      c.restore();
    }
    /** Bring the mark down onto the picture, where it is already printed. */
    function pressStamp() {
      if (!mark || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const k = picture.clientWidth / picture.naturalWidth,
        { x, y, wide, tall } = markAt(picture.naturalWidth, picture.naturalHeight);
      Object.assign(stamp.style, { left: `${picture.offsetLeft + x * k}px`, top: `${picture.offsetTop + y * k}px`, width: `${wide * k}px`, height: `${tall * k}px` });
      stamp.hidden = false;
      stamp.animate({ scale: [1.3, 1], rotate: ['4deg', '-2deg'] }, { duration: 180, easing: 'cubic-bezier(0.4, 0, 1, 1)' }).finished.then(() => (stamp.hidden = true), () => {});
    }
    stampButton.addEventListener('click', async () => {
      stamped = !stamped;
      stampButton.textContent = stamped ? 'Leave the logo off' : 'Add the logo';
      if ((await develop()) && stamped) pressStamp();
    });
    // Draw the sheet once, sharp enough to print, then put the screen back.
    async function snapshot() {
      const { width, height } = canvas,
        k = Math.max(1, Math.min(2, 4096 / Math.max(canvas.clientWidth, canvas.clientHeight)) / (width / canvas.clientWidth));
      canvas.width = Math.round(width * k);
      canvas.height = Math.round(height * k);
      drawLines(outline, { zoom: 1, x: 0, y: 0 });
      render({ whole: true, sheet: ground === GROUNDS[0] ? [1, 1, 1] : undefined }); // paper prints as pure white
      const copy = document.createElement('canvas');
      // One of a painter's pictures is a canvas with edges, so what is outside them is left off.
      const kx = canvas.width / canvas.clientWidth,
        rim = 5,
        [x, y, w, h] = page?.framed
          ? [page.x + rim * page.zoom, page.y + rim * page.zoom, (page.drawn[2] - 2 * rim) * page.zoom, (page.drawn[3] - 2 * rim) * page.zoom].map((v) => Math.round(v * kx))
          : [0, 0, canvas.width, canvas.height];
      copy.width = w;
      copy.height = h;
      copy.getContext('2d').drawImage(canvas, -x, -y);
      canvas.width = width;
      canvas.height = height;
      printPage();
      show();
      if (stamped) await sign(copy);
      return new Promise((done) => copy.toBlob(done, 'image/png'));
    }
    async function develop() {
      const mine = ++take;
      status.textContent = '';
      const blob = await snapshot();
      if (mine !== take || !finished.open) return;
      if (!blob) {
        status.textContent = "The picture didn't come out. Go back and try again.";
        return;
      }
      file = new File([blob], page ? `wet-paint-${page.name.toLowerCase().replaceAll(' ', '-')}.png` : 'wet-paint.png', { type: 'image/png' });
      const old = fileURL;
      fileURL = URL.createObjectURL(blob);
      picture.src = saveLink.href = fileURL;
      picture.alt = page ? `Your painting: ${page.alt}` : 'Your painting';
      saveLink.download = file.name;
      if (old) URL.revokeObjectURL(old);
      // A phone's own share menu reaches every app on it. A computer's rarely includes social sites, so those get buttons.
      const canShare = !!navigator.canShare?.({ files: [file] }),
        phone = matchMedia('(pointer: coarse)').matches;
      shareButton.hidden = !canShare;
      shareButton.classList.toggle('main', phone);
      shareButton.textContent = phone ? 'Share your painting' : 'Mail, Messages and more';
      post.hidden = canShare && phone;
      copyButton.hidden = !canCopy() || (canShare && phone);
      for (const b of placeButtons) b.disabled = false;
      await picture.decode().catch(() => {});
      if (mine !== take || !finished.open) return;
      setPrint();
      return true;
    }
    for (const button of placeButtons)
      button.addEventListener('click', () => file && postTo(button.dataset.place, { text: WORDS, link: SITE, file, saveLink, status }));
    // Printing swaps the whole page for the picture; the rules are in WetPaint.astro.
    let printed = null;
    function setPrint() {
      clearPrint();
      const img = picture.cloneNode();
      img.removeAttribute('data-picture');
      const turn = document.createElement('style');
      turn.textContent = `@page { size: ${picture.naturalWidth > picture.naturalHeight ? 'landscape' : 'portrait'}; margin: 10mm; }`;
      printed = document.createElement('div');
      printed.className = 'painting-print';
      printed.append(turn, img);
      document.body.append(printed);
    }
    function clearPrint() {
      printed?.remove();
      printed = null;
    }
    finishButton.addEventListener('click', () => {
      openPanel(null);
      for (const b of placeButtons) b.disabled = true; // until the picture is ready
      finished.showModal();
      develop().then((out) => out && stamped && pressStamp());
    });
    finishedLines.addEventListener('click', () => {
      lines = !lines;
      refresh();
      develop();
    });
    finished.addEventListener('close', () => {
      take++;
      clearPrint();
      picture.removeAttribute('src');
      saveLink.removeAttribute('href');
      if (fileURL) URL.revokeObjectURL(fileURL);
      fileURL = '';
      file = null;
      show();
      wake();
    });
    $('[data-back]').addEventListener('click', () => finished.close());
    printButton.addEventListener('click', () => {
      if (printed) window.print();
    });
    shareButton.addEventListener('click', async () => {
      if (!file) return;
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if (e.name !== 'AbortError') status.textContent = "Sharing didn't work here. Save the picture and send it yourself.";
      }
    });
    copyButton.addEventListener('click', async () => {
      if (!file) return;
      try {
        await copyPicture(file);
        status.textContent = 'Copied. Paste it into a message or post.';
      } catch {
        status.textContent = "Copying didn't work here. Save the picture instead.";
      }
    });

    // ---- Opening strokes, so nobody meets a blank page ----
    let script = [];
    function opening() {
      const w = root.clientWidth,
        h = root.clientHeight,
        m = Math.min(w, h),
        out = [];
      // On a short sheet the strokes move closer together, so they end above the hint instead of under it.
      const roof = h * 0.16,
        floor = hint.getBoundingClientRect().top - root.getBoundingClientRect().top - 6,
        squeeze = Math.min(1, (floor - roof) / (h * 0.44)),
        down = (f) => roof + (f * h - roof) * squeeze;
      const stroke = (paint, radius, tip, pts, wait, degrees = null) => {
        const b = newBrush(
          tubes.findIndex(([name]) => name === paint),
          radius,
          TIPS.findIndex(([name]) => name === tip),
        );
        b.degrees = degrees;
        b.seed = out.length * 0.013 + 0.2;
        for (let i = 0; i < wait; i++) out.push(null);
        const n = 34;
        for (let i = 0; i <= n; i++) {
          const t = i / n,
            s = t * t * (3 - 2 * t),
            k = 1 - s;
          const f = (j) =>
            k * k * k * pts[0][j] + 3 * k * k * s * pts[1][j] + 3 * k * s * s * pts[2][j] + s * s * s * pts[3][j];
          out.push([b, f(0), f(1)]);
        }
      };
      const r = Math.max(20, m * 0.062) * (0.5 + squeeze / 2);
      stroke(
        'Cobalt blue',
        r,
        'Round',
        [
          [w * 0.14, down(0.36)],
          [w * 0.34, down(0.1)],
          [w * 0.52, down(0.52)],
          [w * 0.8, down(0.24)],
        ],
        12,
      );
      stroke(
        'Cadmium yellow',
        r * 0.9,
        'Flat',
        [
          [w * 0.24, down(0.5)],
          [w * 0.44, down(0.3)],
          [w * 0.58, down(0.6)],
          [w * 0.9, down(0.38)],
        ],
        8,
      );
      stroke(
        'Orange',
        r * 0.75,
        'Angled',
        [
          [w * 0.42, down(0.2)],
          [w * 0.52, down(0.24)],
          [w * 0.62, down(0.3)],
          [w * 0.7, down(0.54)],
        ],
        8,
        45,
      );
      return out;
    }

    // ---- Loop: runs only while something is wet ----
    // and only while the page is on screen.
    let last = 0,
      visible = true,
      awakeUntil = 0,
      going = false,
      debt = 0;
    const rest = () => (touched ? DRY_SECONDS : OPENING_SECONDS) * 1000;
    function wake() {
      awakeUntil = performance.now() + rest();
      if (!going) {
        going = true;
        last = performance.now();
        requestAnimationFrame(tick);
      }
    }
    function advance() {
      const next = script.shift();
      if (next) dab(...next);
      for (const b of brushes.values()) {
        if (!b.moved) dab(b, b.x, b.y, true);
        b.moved = false;
      }
      for (let i = 0; i < STEPS; i++) step();
    }
    function tick(now) {
      debt = Math.min(debt + (now - last) * 0.06, 2);
      last = now; // same speed at 60 and 120 Hz
      while (debt >= 1) {
        advance();
        debt--;
      }
      show();
      if (script.length || brushes.size) awakeUntil = now + rest();
      // The paint holds still while the finished picture is up.
      if (visible && !finished.open && now < awakeUntil) requestAnimationFrame(tick);
      else going = false;
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      hint.textContent = keptPainting() ? 'The paint stopped. Reload the page to get your painting back.' : 'The paint stopped. Reload the page to start again.';
      hint.classList.remove('gone');
    });

    // ---- Keeping the painting through a trip to the mixer or a reload ----
    let unsaved = false,
      saving = Promise.resolve(true),
      soon = 0;
    // Save shortly after the brush comes to rest, so there is little left to do when the page goes away.
    function changed() {
      unsaved = true;
      clearTimeout(soon);
      soon = setTimeout(() => (brushes.size ? changed() : keep()), 2500);
    }
    /** Resolves to whether the painting is safely stored. */
    function keep() {
      clearTimeout(soon);
      if (scratch) return Promise.resolve(false);
      return (saving = saving.then(async (stored) => {
        if (!unsaved) return stored;
        try {
          unsaved = false;
          if (!page && ground === GROUNDS[0] && !(painted && touched)) await forgetPainting();
          else await store();
          return true;
        } catch {
          unsaved = true;
          return false;
        }
      }));
    }
    /** Everything about the painting but the paint and the drawing. */
    const describe = () => ({
      w: W,
      h: H,
      scale,
      shown: canvas.clientWidth, // the drawing's place is measured on a sheet this wide
      painted,
      damp,
      lines,
      ground: ground.name,
      setup: setup?.id,
      regular,
      color: colors[picked('paint')],
      size: picked('size'),
      tip: TIPS[picked('tip')][0],
      way: chosen('way').value,
      degrees: angle.degrees,
      body: BODIES[picked('body')].name,
      view: { ...view },
    });
    async function store() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, wet.now.fbo);
      // Half floats are what the layers hold, but not every graphics card will hand them over.
      const half = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.HALF_FLOAT && gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_FORMAT) === gl.RGBA;
      const read = (l) => {
        const cells = new (half ? Uint16Array : Float32Array)(l.w * l.h * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
        gl.readPixels(0, 0, l.w, l.h, gl.RGBA, half ? gl.HALF_FLOAT : gl.FLOAT, cells);
        return cells;
      };
      // One number per cell. Four plain floats is the one format every browser will read it in.
      const readBody = (l) => {
        const cells = new Float32Array(l.w * l.h * 4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, l.fbo);
        gl.readBuffer(gl.COLOR_ATTACHMENT1);
        gl.readPixels(0, 0, l.w, l.h, gl.RGBA, gl.FLOAT, cells);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        return new Float32Array(l.w * l.h).map((_, i) => cells[i * 4]);
      };
      const painting = {
        ...describe(),
        half,
        wet: read(wet.now),
        dry: read(dry.now),
        older,
        made,
        stiffness: readBody(wet.now),
        fixed: !!fixed,
        work,
        fresh,
      };
      const small = document.createElement('canvas');
      small.width = 144;
      small.height = 108;
      const k = Math.max(small.width / canvas.width, small.height / canvas.height),
        c = small.getContext('2d');
      c.imageSmoothingQuality = 'high';
      if (view.zoom > 1) render({ whole: true });
      c.drawImage(canvas, (small.width - canvas.width * k) / 2, (small.height - canvas.height * k) / 2, canvas.width * k, canvas.height * k);
      if (view.zoom > 1) render();
      if (gl.isContextLost()) throw new Error('nothing to read');
      if (page) {
        const { img, ...rest } = page;
        // A starter drawing can be fetched again. A sketch only exists here.
        if (page.photo) page.blob = rest.blob ??= await new Promise((done) => img.toBlob(done));
        painting.page = rest;
      }
      await keepPainting(painting, small.toDataURL('image/jpeg', 0.8));
    }
    // A sketch starts out as a canvas, and browsers shrink those a little differently from pictures.
    function onCanvas(img) {
      const sheet = document.createElement('canvas');
      sheet.width = img.naturalWidth;
      sheet.height = img.naturalHeight;
      sheet.getContext('2d').drawImage(img, 0, 0);
      return sheet;
    }
    async function bringBack() {
      const kept = await fetchPainting();
      if (!kept) return false;
      let drawing = null;
      if (kept.page) {
        const img = new Image(),
          url = kept.page.blob ? URL.createObjectURL(kept.page.blob) : kept.page.src;
        img.src = url;
        // Without its drawing, the paint still comes back.
        drawing = await img.decode().then(
          () => ({ ...kept.page, img: kept.page.blob ? onCanvas(img) : img }),
          () => null,
        );
        if (kept.page.blob) URL.revokeObjectURL(url);
      }
      const sheet = (format, inside, kind, cells, l) => {
        gl.bindTexture(gl.TEXTURE_2D, l);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        gl.texImage2D(gl.TEXTURE_2D, 0, inside, kept.w, kept.h, 0, format, kind, cells);
      };
      setOut(kept, drawing, kept.fixed, () => {
        const [w, d] = [layer(kept.w, kept.h, 'wet'), layer(kept.w, kept.h)],
          kind = kept.half ? gl.HALF_FLOAT : gl.FLOAT;
        sheet(gl.RGBA, gl.RGBA16F, kind, kept.wet, w.tex);
        sheet(gl.RGBA, gl.RGBA16F, kind, kept.dry, d.tex);
        if (kept.stiffness) sheet(gl.RED, gl.R16F, gl.FLOAT, kept.stiffness, w.body);
        return [w, d];
      });
      if (kept.work) ({ work, fresh } = kept);
      // A mix sent over from the mixer goes on the brush. Otherwise it is the color from before.
      say(location.hash.startsWith('#paint=') ? 'Your painting is back, and your mix is on the brush.' : 'Your painting is back.');
      return true;
    }
    /** Put a painting on the paper with everything around it. apart: keep its own shape. lay() gives its wet and dry paint as layers. */
    function setOut(kept, drawing, apart, lay) {
      // Start the sheet again at the scale it was painted at, then lay the paint back down.
      forgetHistory();
      for (const l of [wet.now, wet.next, dry.now, dry.next]) free(l);
      wet = dry = null;
      W = H = 0;
      fixed = apart ? { w: kept.w, h: kept.h, shown: kept.shown } : null;
      scale = kept.scale;
      ({ painted, damp, lines } = kept);
      page = drawing;
      touched = true;
      const theirs = setups.find(({ id }) => id === kept.setup) ?? null;
      useSetup(theirs, !!theirs && !!kept.regular);
      if (Array.isArray(kept.older)) ({ older, made } = kept); // as they were, so a mix made since then shows
      showPicture();
      resize();
      if (fixed && canvas.clientWidth === root.clientWidth && Math.abs(canvas.clientHeight - root.clientHeight) < 2) {
        fixed = null; // it fills this screen too, so it can go on like any other
        resize();
      }
      lay().forEach((from, i) => {
        run('copy', [wet, dry][i].now, { src: from, off: [0, kept.h - H] });
        free(from);
      });
      const size = $(`input[name="size"][value="${Number(kept.size)}"]`);
      if (size) size.checked = true;
      const tip = TIPS.findIndex(([name]) => name === (OLD_TIPS[kept.tip] ?? kept.tip));
      $(`input[name="tip"][value="${Math.max(0, tip)}"]`).checked = true;
      if (WAYS.some(([way]) => way === kept.way)) setWay(kept.way);
      if (kept.degrees !== undefined) angle.turnTo(kept.degrees);
      const body = BODIES.findIndex(({ name }) => name === kept.body);
      if (body >= 0) $(`input[name="body"][value="${body}"]`).checked = true;
      showBrush();
      $(`input[name="ground"][value="${Math.max(0, GROUNDS.findIndex(({ name }) => name === kept.ground))}"]`).checked = true;
      showGround();
      showMixes(location.hash.startsWith('#paint=') ? undefined : kept.color);
      // Straight back from the mixer, carry on in the same spot. At any other time, start with the whole painting.
      if (kept.view && (location.hash.startsWith('#paint=') || performance.getEntriesByType('navigation')[0]?.type === 'back_forward')) zoom.set(kept.view);
      refresh();
      show();
    }

    // ---- Saving to the visitor's player, to carry on another day or in another browser ----
    // The server keeps it as text. saved-paintings.js runs the panel and is only fetched once someone opens it.
    const keepButton = $('[data-keep-toggle]');
    let saver = null,
      fetching = null;
    function startSaver() {
      if (saver) return saver.open();
      fetching ??= import('./saved-paintings.js')
        .then(({ mountSaved }) => {
          saver = mountSaved({ panel: $('[data-keep]'), art });
          saver.open();
        })
        .catch(() => {
          fetching = null;
          $('[data-keep-note]').textContent = 'This didn’t load. Close it and try again.';
        });
    }
    const art = {
      now: () => ({ id: work.id, fresh, any: !!page || (painted && touched), sketch: !!page?.photo, apart: !!fixed }),
      /** This painting, ready to send: { title, thumb, data, done(id) }. */
      pack() {
        // Let the opening strokes land first.
        for (const next of script) if (next) dab(...next);
        script = [];
        const mixes = readMixes(),
          at = canvas.clientWidth,
          { view: _, ...about } = describe();
        const mine = shown.filter(({ code }) => code && !page?.mixes?.some((mix) => mix.code === code));
        const saved = { v: 1, ...about, mixes: mine.map(({ code, hex, name, short }) => ({ code, hex, name: name ?? mixes.find((mix) => mix.code === code)?.name, short })), paint: packPaint() };
        if (page) {
          const { img, x, y, zoom, name, src, alt, frame, drawn, photo } = page;
          saved.page = { x, y, zoom, name, setup: page.framed && setup?.id };
          // The site has its own drawings. A sketch only exists here, so it goes along.
          if (photo) Object.assign(saved.page, { src, alt, frame, drawn, photo, sketch: shrink(img, 1400, 0.8) });
        }
        render({ whole: true });
        const thumb = shrink(canvas, 280, 0.75);
        show();
        if (gl.isContextLost()) throw new Error('The paint stopped, so it can’t be saved. Reload the page.');
        const packed = work;
        fresh = false;
        const title = page ? page.name[0].toUpperCase() + page.name.slice(1) : 'Painting';
        return {
          title,
          thumb,
          data: JSON.stringify(saved),
          done(id) {
            packed.id = id;
            changed();
          },
          failed() {
            if (work === packed) fresh = true;
          },
        };
      },
      /** Bring out a painting from the server, in place of this one. */
      async open(id, saved) {
        if (saved?.v !== 1 || !(saved.w > 0 && saved.h > 0 && saved.w * saved.h < 3e6 && saved.scale > 0)) throw new Error('That painting can’t be opened here. Reload the page and try again.');
        const mine = ++choice;
        const [paint, drawing] = await Promise.all([pictureFrom(saved.paint), drawingOf(saved.page)]);
        if (mine !== choice) return;
        script = [];
        for (const id of brushes.keys()) endStroke(id);
        zoom.set({ zoom: 1, x: 0, y: 0 });
        lastSpot = null;
        // The mixes it was painted with come along to a new browser.
        const have = readMixes(),
          extra = (saved.mixes ?? []).filter(({ code }) => !have.some((mix) => mix.code === code));
        if (extra.length) writeMixes([...extra, ...have]);
        const theirs = (saved.mixes ?? []).map(({ code }) => code);
        setOut({ ...saved, older: codes().filter((code) => !theirs.includes(code)), made: { [saved.setup]: theirs } }, drawing, true, () => unpackPaint(paint, saved.w, saved.h));
        work = { id };
        fresh = false;
        hint.classList.add('gone');
        openPanel(null);
        changed();
        wake();
        say('Your painting is back.');
      },
      /** Blank paper that fills the screen again. */
      clean() {
        if (!fixed) return turnTo(null);
        turnTo(null, true);
        fixed = null;
        scale = 0;
        resize();
        showGround();
        forgetHistory();
      },
      close: () => openPanel(null),
      dropped: (id) => {
        if (work.id === id) {
          work.id = '';
          fresh = true;
        }
        changed();
      },
      say,
    };
    /** The drawing a saved painting was on, or null if there was none or the site no longer has it. */
    async function drawingOf(on) {
      if (!on) return null;
      const place = { x: on.x, y: on.y, zoom: on.zoom };
      if (on.sketch) {
        const { src, alt, name, frame, drawn, photo } = on;
        return { ...place, src, alt, name, frame, drawn, photo, img: onCanvas(await pictureFrom(on.sketch)) };
      }
      const one = starters.find((b) => b.dataset.src && b.dataset.name === on.name),
        theirs = setups.find(({ id }) => id === on.setup)?.drawings.find(({ name }) => name === on.name),
        drawing = theirs ? framed(theirs) : one && starter(one);
      if (!drawing) return null;
      const img = new Image();
      img.src = drawing.src;
      return img.decode().then(
        () => ({ ...drawing, ...place, img }),
        () => {
          throw new Error('Its drawing didn’t load. Try again.');
        },
      );
    }
    function packPaint() {
      const [w, h] = sheetSize(W, H),
        mixed = [0, 1].map((which) => {
          const l = layer(W, H);
          run('premix', l, { which });
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, l.tex);
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
          return l;
        });
      const sheet = bytes(w, h);
      run('pack', sheet, { src: mixed[0], skin: mixed[1], slot: slotOf(W, H) });
      const pixels = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      [...mixed, sheet].forEach(free);
      return toPicture(pixels, w, h);
    }
    function unpackPaint(img, w, h) {
      const [sw, sh] = sheetSize(w, h);
      if (img.naturalWidth !== sw || img.naturalHeight !== sh) throw new Error('That painting can’t be opened.');
      const sheet = bytes(sw, sh, img);
      const layers = ['wet', undefined].map((kind, which) => {
        const l = layer(w, h, kind);
        run('unpack', l, { src: sheet, slot: slotOf(w, h), which });
        return l;
      });
      free(sheet);
      return layers;
    }
    /** A sheet of plain pixels, blank or from a picture. */
    function bytes(w, h, img) {
      const tex = gl.createTexture(),
        fbo = gl.createFramebuffer();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); // these are numbers, not colors to correct
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, body: null, fbo, w, h };
    }
    addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', () => document.hidden && keep());

    function begin() {
      if (scratch) return refresh();
      if (savedCount()) hint.textContent = 'Welcome back. Your saved paintings are under Save.';
      script = opening();
      painted = damp = true;
      refresh();
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        while (script.length) advance();
        for (let i = 0; i < 300; i++) step();
        show();
      }
    }
    resize();
    showGround();
    layDown();
    if (!scratch && keptPainting()) {
      root.inert = true;
      bringBack()
        .catch(() => false)
        .then(async (back) => {
          root.inert = false;
          if (!(await setupFromLink()) && !back) begin();
          wake();
        });
    } else setupFromLink().then((set) => set || begin());
    tidyPaintings().catch(() => {});
    wake();
    new ResizeObserver(resize).observe(root);
    new IntersectionObserver(([entry]) => {
      const was = visible;
      visible = entry.isIntersecting;
      if (visible && !was) wake();
      // Scrolled away from, it goes back to showing the whole painting.
      if (!visible && view.zoom > 1) {
        zoom.set({ zoom: 1, x: 0, y: 0 });
        changed();
      }
    }).observe(root);
    root.paint = { advance, show, art }; // for stepping it by hand from the console
  }
}
