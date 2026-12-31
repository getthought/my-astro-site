// How a painting is packed up to be saved on the server. The paint is five sheets of numbers, laid side by side in one
// JPEG: the color of the wet and the dry paint, how thick each lies, and how stiff the wet paint is. That is about a
// thirtieth of its size in memory, and every browser can write and read it.
const SLOTS = [2, 3]; // across and down
const QUALITY = 0.92;
const DEEP = 12; // the thickest paint it can hold
const roundUp = (v) => Math.ceil(v / 16) * 16; // a JPEG works in blocks of 16, so each sheet gets its own
export const sheetSize = (w, h) => [roundUp(w) * SLOTS[0], roundUp(h) * SLOTS[1]];

/** Shader code shared with wet-paint.js, which has the paint's own functions toKS and toRGB. */
export const PACK = {
  // Paint times how much there is, so that shrinking it averages the colors.
  premix: `uniform float which; out vec4 o; void main(){ ivec2 p=ivec2(gl_FragCoord.xy);
      if(which<.5){ o=texelFetch(wet,p,0); } else { vec4 d=texelFetch(dry,p,0); o=vec4(d.rgb,1.)*d.a; } }`,
  // Where there is no paint, the color carries on from the paint nearby, or the JPEG would smudge the edges.
  pack: `uniform sampler2D src, skin; uniform vec2 slot; out vec4 o;
    vec3 near(sampler2D t,ivec2 p){ vec4 c=texelFetch(t,p,0); vec2 u=(vec2(p)+.5)/res;
      for(float l=1.;l<11.&&c.a<.02;l+=1.) c=textureLod(t,u,l);
      return c.a<1e-3?vec3(.9):toRGB(c.rgb/c.a); }
    void main(){ ivec2 at=ivec2(gl_FragCoord.xy/slot), p=min(ivec2(mod(gl_FragCoord.xy,slot)),ivec2(res)-1);
      int n=at.x+at.y*2; float a=texelFetch(wet,p,0).a; vec3 c=vec3(0.);
      if(n==0) c=near(src,p);
      else if(n==1) c=near(skin,p);
      else if(n==2) c=vec3(sqrt(a/${DEEP}.));
      else if(n==3) c=vec3(sqrt(texelFetch(dry,p,0).a/${DEEP}.));
      else if(n==4) c=vec3(a>.01?clamp(texelFetch(body,p,0).r/a/12.+.5,0.,1.):.5);
      o=vec4(c,1.); }`,
  unpack: `uniform sampler2D src; uniform vec2 slot; uniform float which; layout(location=0) out vec4 o; layout(location=1) out float ob;
    vec3 at(float x,float y){ return texelFetch(src,ivec2(gl_FragCoord.xy+slot*vec2(x,y)),0).rgb; }
    void main(){ float v=at(which,1.).r, a=v*v*${DEEP}.; if(a<.006){ o=vec4(0.); ob=0.; return; }
      vec3 k=toKS(max(at(which,0.),vec3(.05)));
      o=which<.5?vec4(k,1.)*a:vec4(k,a); ob=(at(0.,2.).r-.5)*12.*a; }`,
};
export const slotOf = (w, h) => [roundUp(w), roundUp(h)];

/** Pixels, as the graphics card reads them, to a JPEG in a data URL. */
export function toPicture(pixels, w, h) {
  const sheet = document.createElement('canvas');
  sheet.width = w;
  sheet.height = h;
  sheet.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer), w, h), 0, 0);
  return sheet.toDataURL('image/jpeg', QUALITY);
}
/** A canvas as a JPEG, no longer than most on its longest side. */
export function shrink(source, most, quality) {
  const k = Math.min(1, most / Math.max(source.width, source.height)),
    sheet = document.createElement('canvas');
  sheet.width = Math.max(1, Math.round(source.width * k));
  sheet.height = Math.max(1, Math.round(source.height * k));
  const c = sheet.getContext('2d');
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, 0, 0, sheet.width, sheet.height);
  return sheet.toDataURL('image/jpeg', quality);
}
export async function pictureFrom(url) {
  if (!/^data:image\/jpeg;base64,/.test(url)) throw new Error('not a picture');
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
