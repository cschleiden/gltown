// Makes pictures small on the graphics card. A picture normally lies there with four bytes for every point, however small its file is. Graphics cards can also read
// blocks of 4 x 4 points in 16 bytes, a quarter of that. The card packs them itself while the game loads, so this works for drawn pictures as well as for scanned ones,
// and there is nothing more to download. Computers read BC7 (BC5 for normal maps), phones ASTC (EAC for normal maps); where a card reads neither, all stays as it was.
// press(texture) gives back a texture to use in its place. Set colorSpace, flipY, wrapping, anisotropy and filters before; what the picture was drawn on is not needed afterwards.
// Not for pictures that change later. tests/press.mjs compares packed pictures with the originals.
import * as THREE from 'three';

const HEAD = `#version 300 es
precision highp float; precision highp int; uniform sampler2D from; uniform int level; uniform bool srgb; out highp uvec4 block;
vec4 at(int i) { ivec2 s = textureSize(from, level); vec4 c = texelFetch(from, min(ivec2(gl_FragCoord.xy) * 4 + ivec2(i & 3, i >> 2), s - 1), level); if (srgb) c.rgb = mix(c.rgb * 12.92, 1.055 * pow(max(c.rgb, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c.rgb)); return c; }`;

// A line through the colours of the block, from a to b, and where on it each point lies (w, in N steps). Then the ends are settled once more for those steps.
const LINE = (N) => `
vec4 c[16]; int w[16];
void place(vec4 a, vec4 b) { vec4 d = b - a; float l = max(dot(d, d), 1e-9); for (int i = 0; i < 16; i++) w[i] = int(clamp(dot(c[i] - a, d) / l, 0., 1.) * ${N}. + .5); }
void line(out vec4 a, out vec4 b) {
  vec4 mid = vec4(0.), low = vec4(1.), high = vec4(0.); for (int i = 0; i < 16; i++) { c[i] = at(i); mid += c[i] / 16.; low = min(low, c[i]); high = max(high, c[i]); }
  mat4 m = mat4(0.); for (int i = 0; i < 16; i++) { vec4 d = c[i] - mid; m += outerProduct(d, d); }
  vec4 v = high - low + 1e-5; int big = 0; for (int i = 1; i < 4; i++) if (m[i][i] > m[big][big]) big = i; for (int i = 0; i < 4; i++) if (m[big][i] < 0.) v[i] = -v[i];
  for (int k = 0; k < 6; k++) { v = m * v; v /= max(max(abs(v.x), abs(v.y)), max(max(abs(v.z), abs(v.w)), 1e-9)); }
  float l = max(dot(v, v), 1e-9), s0 = 1e9, s1 = -1e9; for (int i = 0; i < 16; i++) { float s = dot(c[i] - mid, v) / l; s0 = min(s0, s); s1 = max(s1, s); }
  a = clamp(mid + v * s0, 0., 1.); b = clamp(mid + v * s1, 0., 1.);
  for (int k = 0; k < 2; k++) {
    place(a, b); float aa = 0., ab = 0., bb = 0.; vec4 p = vec4(0.), q = vec4(0.);
    for (int i = 0; i < 16; i++) { float t = float(w[i]) / ${N}., u = 1. - t; aa += u * u; ab += u * t; bb += t * t; p += c[i] * u; q += c[i] * t; }
    float det = aa * bb - ab * ab; if (det > 1e-3) { a = clamp((p * bb - q * ab) / det, 0., 1.); b = clamp((q * aa - p * ab) / det, 0., 1.); }
  }
}
uvec4 bits = uvec4(0u); int used = 0;
void put(uint v, int n) { int i = used >> 5, s = used & 31; bits[i] |= v << s; if (s + n > 32) bits[i + 1] |= v >> (32 - s); used += n; }`;

const BC7 = `${HEAD}${LINE('15')}
void ends(vec4 e, out uvec4 q, out uint p, out vec4 back) { // 7 bits and one that all four share; what is opaque stays opaque
  float best = 1e9; for (uint k = e.a > .998 ? 1u : 0u; k < 2u; k++) { uvec4 t = uvec4(clamp(floor((e * 255. - float(k)) / 2. + .5), 0., 127.)); vec4 r = vec4(t * 2u + k) / 255., d = r - e; float m = dot(d, d); if (m < best) { best = m; q = t; p = k; back = r; } }
}
void main() {
  vec4 a, b, ra, rb; line(a, b); uvec4 qa, qb; uint pa, pb; ends(a, qa, pa, ra); ends(b, qb, pb, rb); place(ra, rb);
  if (w[0] > 7) { uvec4 t = qa; qa = qb; qb = t; uint u = pa; pa = pb; pb = u; for (int i = 0; i < 16; i++) w[i] = 15 - w[i]; } // the first point's highest bit is not stored
  put(64u, 7); for (int i = 0; i < 4; i++) { put(qa[i], 7); put(qb[i], 7); } put(pa, 1); put(pb, 1); for (int i = 0; i < 16; i++) put(uint(w[i]), i == 0 ? 3 : 4);
  block = bits;
}`;

const ASTC = `${HEAD}${LINE('7')}
void main() { // one line of colours, 8 bits an end, 8 steps; no transparency
  vec4 a, b; line(a, b); uvec3 qa = uvec3(a.rgb * 255. + .5), qb = uvec3(b.rgb * 255. + .5); if (qa.r + qa.g + qa.b > qb.r + qb.g + qb.b) { uvec3 t = qa; qa = qb; qb = t; } // the darker end first, or it would be read as another kind of block
  place(vec4(vec3(qa) / 255., 1.), vec4(vec3(qb) / 255., 1.));
  put(0x53u, 11); put(0u, 2); put(8u, 4); for (int i = 0; i < 3; i++) { put(qa[i], 8); put(qb[i], 8); }
  for (int i = 0; i < 16; i++) for (int k = 0; k < 3; k++) { int n = 127 - (i * 3 + k); bits[n >> 5] |= (uint(w[i] >> k) & 1u) << (n & 31); } // from the far end, the other way round
  block = bits;
}`;

// Normal maps keep two of the three numbers, each packed by itself; the third follows from them.
const BC5 = `${HEAD}
uvec2 one(int k) {
  float v[16], low = 1., high = 0.; for (int i = 0; i < 16; i++) { v[i] = at(i)[k]; low = min(low, v[i]); high = max(high, v[i]); }
  uint a = uint(high * 255. + .5), b = uint(low * 255. + .5); uvec2 r = uvec2(a | b << 8, 0u); if (a == b) return r; float A = float(a) / 255., B = float(b) / 255.;
  for (int i = 0; i < 16; i++) { int s = int(clamp((A - v[i]) / (A - B), 0., 1.) * 7. + .5); uint n = s == 0 ? 0u : s == 7 ? 1u : uint(s + 1); int at_ = 16 + i * 3; if (at_ < 32) { r.x |= n << at_; if (at_ > 29) r.y |= n >> (32 - at_); } else r.y |= n << (at_ - 32); }
  return r;
}
void main() { block = uvec4(one(0), one(1)); }`;

const EAC = `${HEAD}
const int T[64] = int[64](2,5,8,14, 2,6,9,12, 1,4,7,12, 1,3,5,12, 2,5,7,11, 2,6,8,10, 3,6,7,10, 2,4,7,10, 1,5,7,9, 1,4,7,9, 1,3,7,9, 1,4,6,9, 2,3,6,9, 0,1,2,9, 3,5,7,8, 2,4,6,8); // steps up; down it is one more
uvec2 one(int k) {
  float v[16], low = 1., high = 0.; for (int i = 0; i < 16; i++) { v[i] = at(i)[k]; low = min(low, v[i]); high = max(high, v[i]); }
  float best = 1e9; int bt = 0, bm = 1, bb = 128;
  for (int t = 0; t < 16; t++) { float reach = float(T[t * 4 + 3] * 2 + 1); int m = clamp(int((high - low) * 255. / reach + .99), 1, 15), base = clamp(int((high + low) * 127.5 + .5 * float(m) + .5), 0, 255); float sum = 0.;
    for (int i = 0; i < 16; i++) { float e = 1e9; for (int s = 0; s < 4; s++) { int n = T[t * 4 + s]; e = min(e, min(abs(v[i] * 255. - float(base + n * m)), abs(v[i] * 255. - float(base - (n + 1) * m)))); } sum += e * e; }
    if (sum < best) { best = sum; bt = t; bm = m; bb = base; } }
  uvec2 r = uvec2(uint(bb) << 24 | uint(bm) << 20 | uint(bt) << 16, 0u); // the highest bits first
  for (int i = 0; i < 16; i++) { float e = 1e9; uint n = 0u; for (int s = 0; s < 8; s++) { int j = T[bt * 4 + (s & 3)], g = bb + (s < 4 ? -(j + 1) : j) * bm; float d = abs(v[i] * 255. - float(clamp(g, 0, 255))); if (d < e) { e = d; n = uint(s); } }
    int q = 45 - 3 * ((i & 3) * 4 + (i >> 2)); if (q >= 32) r.x |= n << (q - 32); else { r.y |= n << q; if (q > 29) r.x |= n >> (32 - q); } } // column by column
  uvec2 x = r; return (x & 0xffu) << 24 | (x & 0xff00u) << 8 | (x >> 8 & 0xff00u) | x >> 24;
}
void main() { block = uvec4(one(0), one(1)); }`;

let renderer = null, gl, kinds = null, space, buffer; const programs = new Map(), done = new WeakMap(), kept = new WeakSet();
export const pressed = { count: 0, bytes: 0 };

export function setup(r, want) { // want: 'astc' or 'none', for tests
  renderer = r; gl = r.getContext(); const has = (n) => gl.getExtension(n), bc = has('EXT_texture_compression_bptc'), rg = has('EXT_texture_compression_rgtc'), astc = has('WEBGL_compressed_texture_astc'), etc = has('WEBGL_compressed_texture_etc');
  kinds = want === 'none' ? null : bc && rg && want !== 'astc' ? { colour: [BC7, bc.COMPRESSED_RGBA_BPTC_UNORM_EXT, bc.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT], alpha: true, normal: [BC5, rg.COMPRESSED_RED_GREEN_RGTC2_EXT, 0, THREE.RED_GREEN_RGTC2_Format] }
    : astc && etc ? { colour: [ASTC, astc.COMPRESSED_RGBA_ASTC_4x4_KHR, astc.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR], alpha: false, normal: [EAC, etc.COMPRESSED_RG11_EAC, 0, THREE.RG11_EAC_Format] } : null;
}

function program(code) {
  if (programs.has(code)) return programs.get(code);
  const p = gl.createProgram(); for (const [type, text] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }'], [gl.FRAGMENT_SHADER, code]]) { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('pictures stay unpacked:', gl.getProgramInfoLog(p)); kinds = null; programs.set(code, null); return null; }
  const made = { p, level: gl.getUniformLocation(p, 'level'), srgb: gl.getUniformLocation(p, 'srgb') }; programs.set(code, made); return made;
}

const WRAP = { [THREE.RepeatWrapping]: 'REPEAT', [THREE.ClampToEdgeWrapping]: 'CLAMP_TO_EDGE', [THREE.MirroredRepeatWrapping]: 'MIRRORED_REPEAT' };
function pack(t, image, [code, plain, srgbFormat], srgb, mips) {
  const made = program(code), w = image.width + 3 & ~3, h = image.height + 3 & ~3; if (!made) return null; // whole blocks only; a point or two more does not show
  if (w !== image.width || h !== image.height) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(image, 0, 0, w, h); image = c; }
  const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, format = srgb ? srgbFormat : plain, size = (n, l) => Math.max(1, n >> l), blocks = (n, l) => Math.ceil(size(n, l) / 4);
  const from = gl.createTexture(), to = gl.createTexture(), out = gl.createTexture(), way = [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER];
  gl.activeTexture(gl.TEXTURE0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(gl.TEXTURE_2D, from); gl.texStorage2D(gl.TEXTURE_2D, levels, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h);
  for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, t.flipY], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE], [gl.UNPACK_ALIGNMENT, 4], [gl.UNPACK_ROW_LENGTH, 0], [gl.UNPACK_SKIP_ROWS, 0], [gl.UNPACK_SKIP_PIXELS, 0]]) gl.pixelStorei(k, v);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); if (mips) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, way[0], mips ? gl.NEAREST_MIPMAP_NEAREST : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, way[1], gl.NEAREST);
  gl.bindTexture(gl.TEXTURE_2D, to); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, blocks(w, 0), blocks(h, 0)); for (const k of way) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  space ??= gl.createFramebuffer(); buffer ??= gl.createBuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, space); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteTexture(from); gl.deleteTexture(to); gl.deleteTexture(out); kinds = null; return null; }
  gl.bindTexture(gl.TEXTURE_2D, out); gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
  for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.SAMPLE_ALPHA_TO_COVERAGE, gl.POLYGON_OFFSET_FILL, gl.RASTERIZER_DISCARD]) gl.disable(c);
  gl.colorMask(true, true, true, true); gl.bindVertexArray(null); gl.useProgram(made.p); gl.uniform1i(made.srgb, srgb ? 1 : 0);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.bufferData(gl.PIXEL_PACK_BUFFER, blocks(w, 0) * blocks(h, 0) * 16, gl.STREAM_COPY); let bytes = 0;
  for (let l = 0; l < levels; l++) {
    const bw = blocks(w, l), bh = blocks(h, l), n = bw * bh * 16; bytes += n; gl.bindTexture(gl.TEXTURE_2D, from); gl.uniform1i(made.level, l); gl.viewport(0, 0, bw, bh); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer); gl.readPixels(0, 0, bw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); // stays on the card
    gl.bindTexture(gl.TEXTURE_2D, out); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, buffer); gl.compressedTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, size(w, l), size(h, l), format, n, 0); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl[WRAP[t.wrapS]]); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl[WRAP[t.wrapT]]); gl.texParameteri(gl.TEXTURE_2D, way[0], mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, way[1], gl.LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp && mips && t.anisotropy > 1) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(t.anisotropy, renderer.capabilities.getMaxAnisotropy()));
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteTexture(from); gl.deleteTexture(to); pressed.count++; pressed.bytes += bytes; return out;
}

class Packed extends THREE.ExternalTexture {
  dispose() { super.dispose(); if (this.own && this.sourceTexture) { gl.deleteTexture(this.sourceTexture); this.sourceTexture = null; } }
}

export function spent(images) { for (const i of images) if (done.has(i) && !kept.has(i)) i.close?.(); } // gives back the pictures that lie packed on the card now

export function press(t, { normal = false, alpha = false, own = false } = {}) { // normal: a normal map; alpha: parts of it are clear; own: used once, and given back by dispose()
  const image = t.image, w = image?.width, h = image?.height; if (!kinds || !w || (alpha && !kinds.alpha)) { if (w) kept.add(image); return t; }
  const kind = normal ? kinds.normal : kinds.colour, srgb = t.colorSpace === THREE.SRGBColorSpace, mips = t.generateMipmaps, key = [srgb, normal, mips, t.flipY, t.wrapS, t.wrapT].join();
  let made = own ? undefined : done.get(image)?.get(key);
  if (!made) { const was = renderer.getRenderTarget(); made = pack(t, image, kind, srgb, mips); renderer.resetState(); renderer.setRenderTarget(was); if (!made) { kept.add(image); return t; } if (!own) (done.get(image) ?? done.set(image, new Map()).get(image)).set(key, made); }
  const p = new Packed(made); for (const k of ['name', 'wrapS', 'wrapT', 'magFilter', 'minFilter', 'anisotropy', 'colorSpace', 'flipY', 'generateMipmaps', 'channel', 'rotation']) p[k] = t[k];
  p.repeat.copy(t.repeat); p.offset.copy(t.offset); p.center.copy(t.center); p.size = [w, h]; p.own = own; if (normal) p.format = kind[3]; return p;
}
