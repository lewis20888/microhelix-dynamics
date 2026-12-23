// Sombreadores del avatar, los mismos de la app Agente IA.
window.SHADERS = {
"quad.vert": `attribute vec2 aPos;
varying vec2 vQ;
void main() { vQ = aPos; gl_Position = vec4(aPos, 0.0, 1.0); }
`,
"stage.frag": `precision highp float;
uniform vec2 uSize;       // píxeles
uniform vec3 uTint;
uniform vec3 uBack;       // fondo de la app
uniform float uTime;
uniform float uFront;     // 0: fondo, resplandor y proyector; 1: haces de luz por delante
uniform float uPower;     // sube con la voz
varying vec2 vQ;
float ring(float d, float r, float w, float s) { return smoothstep(w + s, w, abs(d - r)); }
void main() {
    vec2 p = vQ * vec2(uSize.x / uSize.y, 1.0);   // y: -1 abajo, 1 arriba
    vec2 b = p - vec2(0.0, -0.80);
    vec3 c = vec3(0.0);
    float a = 1.0;
    if (uFront < 0.5) {
        float halo = exp(-dot((p - vec2(0.0, 0.12)) * vec2(1.35, 1.0), (p - vec2(0.0, 0.12)) * vec2(1.35, 1.0)) * 2.1);
        c = mix(uBack * 0.55, uTint * 0.30, halo * 0.8);
        c = mix(uBack, c, smoothstep(1.0, 0.35, abs(vQ.x)) * smoothstep(1.0, 0.45, abs(vQ.y)));   // se funde con la app en los bordes
        // proyector: disco en perspectiva
        vec2 q = b * vec2(1.0, 6.6);
        float d = length(q), px = 5.0 / uSize.y, g = atan(q.y, q.x);
        float disc = smoothstep(0.47, 0.455, d);
        c = mix(c, uTint * 0.10 + vec3(0.010, 0.018, 0.028), disc * 0.9);
        float gaps = step(0.06, abs(fract(g * 0.95493 + uTime * 0.02) - 0.5) );
        float light = ring(d, 0.385, 0.030, 0.012 + px) * gaps;
        light += 0.65 * ring(d, 0.27, 0.0015, px * 1.4) + 0.50 * ring(d, 0.465, 0.002, px * 1.4) + 0.75 * ring(d, 0.56, 0.0015, px * 1.4);
        c += (uTint * 0.75 + 0.35) * light * (0.80 + 0.35 * uPower);
        c += uTint * 0.55 * exp(-pow(abs(d - 0.385) * 9.0, 1.2)) * (0.6 + 0.5 * uPower);
        c += uTint * 0.9 * exp(-d * d * 22.0);
    } else {
        // haces: se abren hacia arriba y se apagan con la altura
        float y = b.y, w = 0.36 + y * 0.46;
        float up = smoothstep(-0.015, 0.03, y) * exp(-max(y, 0.0) * 2.5);
        float x = b.x / max(w, 0.05);
        float cone = smoothstep(1.0, 0.97, abs(x));
        float rays = 0.30 + 0.28 * pow(0.5 + 0.5 * sin(x * 13.0 + sin(uTime * 0.31) * 1.6), 3.0) + 0.24 * pow(0.5 + 0.5 * sin(x * 23.0 - uTime * 0.23), 4.0);
        float edge = 0.55 * smoothstep(0.86, 1.0, abs(x));
        float core = exp(-b.x * b.x * 60.0) * exp(-max(y, 0.0) * 6.5) * smoothstep(-0.03, 0.02, y);
        c = uTint * ((rays + edge) * cone * up * (0.50 + 0.30 * uPower) + core * (0.75 + 0.4 * uPower));
        a = 0.0;                                   // solo suma luz
    }
    gl_FragColor = vec4(c, a);
}
`,
"points.vert": `// Cada partícula sabe su sitio en la cara, hacia dónde mira, su brillo y cómo se mueve con cada gesto.
attribute vec4 aPosQ;     // posición / 8 y azar
attribute vec4 aNor;      // normal y luz ambiental
attribute vec4 aInfoQ;    // brillo x200, tipo (0 piel, 1 ojo, 2 dientes, 3 pelo, 4 ceja, 5 ropa, 9 núcleo), tamaño x200
attribute vec3 aOpenQ;    // gestos / uScale; en el núcleo, eje de giro
attribute vec3 aBlinkQ;   // en el núcleo: x velocidad, y amplitud de onda
attribute vec3 aSmileQ;
attribute vec3 aBrowQ;
uniform float uScale;
uniform mat4 uMvp;
uniform mat3 uRot;
uniform vec4 uMorph;      // boca, párpados, sonrisa, cejas
uniform vec3 uTint;
uniform float uTime;
uniform float uForm;      // 0 deshecho en el proyector, 1 formado
uniform float uVoice;
uniform float uPx;        // píxeles por partícula
uniform float uTurn;
varying vec4 vC;
float s3(float a) { a = clamp(a, 0.0, 1.0); return a * a * (3.0 - 2.0 * a); }
void main() {
    vec3 aPos = aPosQ.xyz * 8.0, aOpen = aOpenQ * uScale, aBlink = aBlinkQ * uScale, aSmile = aSmileQ * uScale, aBrow = aBrowQ * uScale;
    vec4 aInfo = vec4(aInfoQ.x / 200.0, aPosQ.w, aInfoQ.y, aInfoQ.z / 200.0);
    float seed = aInfo.y, kind = aInfo.z;
    float r1 = fract(seed * 57.31), r2 = fract(seed * 131.7), r3 = fract(seed * 317.3);
    vec3 p = aPos, nn = aNor.xyz;
    if (kind > 8.5) {                              // núcleo: cada anillo gira sobre su eje y ondula con la voz
        float a = uTurn * aBlink.x, c = cos(a), s = sin(a);
        p = p * c + cross(aOpen, p) * s + aOpen * dot(aOpen, p) * (1.0 - c);
        float g = atan(p.y, p.x);
        p *= 1.0 + aBlink.y * (0.05 * sin(g * 8.0 + uTime * 6.0) + 0.03 * sin(g * 13.0 - uTime * 9.0)) * (0.15 + 1.6 * uVoice) + 0.03 * sin(uTime * 1.6) + 0.07 * uVoice;
        nn = normalize(p);
        p.y += 6.45;
        p.z += 0.2;
    } else {
        p += aOpen * uMorph.x + aBlink * uMorph.y + aSmile * uMorph.z + aBrow * uMorph.w;
    }
    vec3 n = uRot * nn;
    float y0 = p.y;
    // unas pocas se sueltan y suben; todas tiemblan un poco y vibran con la voz
    float life = fract(uTime * (0.05 + 0.09 * r1) + r2), loose = step(0.962, seed) * step(kind, 0.5 + 4.6 * step(2.5, kind));
    p += loose * (nn * 0.42 * life + vec3(0.07 * sin(uTime * 0.9 + r3 * 40.0), 0.42 * life, 0.0));
    p += 0.0030 * vec3(sin(uTime * 2.1 + r1 * 60.0), sin(uTime * 1.7 + r2 * 60.0), sin(uTime * 1.9 + r3 * 60.0));
    p += nn * uVoice * 0.012 * (0.5 + 0.5 * sin(y0 * 11.0 - uTime * 11.0)); // solo hacia fuera: hacia dentro las taparía la piel
    // abajo se deshace hacia el proyector
    float low = 1.0 - smoothstep(4.78, 5.16, y0);
    if (kind > 8.5) low = 0.0;
    p.y -= low * r1 * 0.14;
    p.x *= 1.0 - low * 0.25 * r2;
    // formación: suben en espiral desde el proyector
    float f = s3(uForm * 2.1 - clamp((y0 - 4.8) * 0.30, 0.0, 1.0) * 0.75 - r3 * 0.35);
    float a = r1 * 6.2832 + uTime * 1.4 + (1.0 - f) * 5.0, rad = 0.16 + 0.62 * r2 + 0.35 * f;
    p = mix(vec3(cos(a) * rad, 4.86 + 1.5 * r3 * uForm, sin(a) * rad * 0.9), p, f);
    // luz
    float front = max(dot(n, vec3(0.0, 0.24, 0.97)), 0.0);
    float side = pow(max(dot(n, normalize(vec3(sign(n.x) * 0.92, 0.10, 0.18))), 0.0), 3.0);
    float ao = mix(0.22, 1.0, smoothstep(0.05, 0.85, aNor.w)), lum = aInfo.x, l;
    if (kind < 0.5) l = (0.05 + 0.80 * pow(front, 1.9)) * mix(0.16, 1.0, smoothstep(0.10, 0.88, lum)) * ao + 0.55 * side * ao + 0.30 * pow(max(dot(n, vec3(0.0, 0.12, 0.993)), 0.0), 26.0) * ao;
    else if (kind < 1.5) l = lum * (0.50 + 0.9 * front);
    else if (kind < 2.5) l = lum * (0.30 + 1.1 * front) * mix(0.50, 1.0, smoothstep(0.0, 0.22, aNor.w)) * mix(0.12, 1.0, smoothstep(0.60, 1.05, aPos.z));
    else if (kind < 3.5) l = (0.05 + 1.75 * lum * lum) * (0.30 + 0.70 * abs(n.z)) * mix(0.45, 1.0, ao) + 0.60 * side * lum;
    else if (kind < 4.5) l = 0.10;
    else if (kind < 5.5) l = lum * (0.16 + 0.70 * front) * ao + 0.40 * side;
    else l = lum * (0.35 + 0.65 * smoothstep(-1.0, 1.0, n.z));
    l *= 0.78 + 0.44 * r1;                         // ninguna brilla igual que su vecina
    l *= 1.0 + 0.16 * sin(uTime * (1.5 + 3.0 * r2) + r3 * 60.0);
    l = mix(0.55 * (0.3 + r1), l, f) * (1.0 - low * (0.35 + 0.65 * r2)) * mix(1.0, 1.7 * (1.0 - life), loose);
    float back = kind > 2.5 && kind < 3.5 || kind > 8.5 ? 1.0 : smoothstep(-0.05, 0.12, n.z);
    l *= mix(1.0, back, f) * (1.0 + 0.16 * uVoice);
    vC = vec4(mix(uTint, vec3(1.0), smoothstep(0.55, 1.5, l) * 0.75) * min(l, 1.6), 1.0);
    gl_Position = uMvp * vec4(p, 1.0);
    gl_Position.z -= 0.0012 * gl_Position.w;
    vC.rgb *= smoothstep(-1.0, -0.84, gl_Position.y / gl_Position.w) * smoothstep(1.0, 0.90, gl_Position.y / gl_Position.w);  // sin corte en los bordes
    float size = uPx * aInfo.w * (0.75 + 0.55 * r2 * r2 + 0.35 * min(l, 1.0)) * (1.0 + loose * 0.5);
    gl_PointSize = max(1.0, size);
    vC.rgb *= mix(min(1.0, size * size), 1.0, 0.35);  // un punto no puede medir menos de un píxel: si debería, brilla menos
    if (l < 0.012) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`,
"points.frag": `precision mediump float;
varying vec4 vC;
uniform float uSoft;
void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    gl_FragColor = vec4(vC.rgb * mix(1.0, smoothstep(1.0, 0.25, d), uSoft), 0.0);
}
`,
"solid.vert": `// Superficie invisible: tapa las partículas que quedan detrás (y oscurece cejas, pestañas y pelo).
attribute vec3 aPos;
attribute vec2 aUv;
attribute vec3 aNor;
attribute vec3 aOpen;
attribute vec3 aBlink;
attribute vec3 aSmile;
attribute vec3 aBrow;
uniform mat4 uMvp;
uniform vec4 uMorph;
uniform float uLift;
varying vec2 vUv;
varying float vY;
void main() {
    vec3 p = aPos + aOpen * uMorph.x + aBlink * uMorph.y + aSmile * uMorph.z + aBrow * uMorph.w + aNor * uLift;
    vUv = aUv;
    vY = p.y - abs(p.x) * 0.10;
    gl_Position = uMvp * vec4(p, 1.0);
}
`,
"solid.frag": `precision mediump float;
uniform sampler2D uTex;
uniform float uAlpha;     // 1: respeta la transparencia de la textura
uniform float uTop;       // solo lo que ya está formado
uniform vec3 uTint;
uniform float uGlow;      // luz interior muy tenue de la piel
varying vec2 vUv;
varying float vY;
void main() {
    float a = mix(1.0, texture2D(uTex, vUv).a, uAlpha);
    if (a < 0.35 || vY < 4.80 || vY > uTop) discard;
    a *= smoothstep(4.85, 5.75, vY); // abajo solo tapa, sin teñir: se ve la luz del proyector
    gl_FragColor = vec4((vec3(0.008, 0.018, 0.034) + uTint * uGlow) * a, a);
}
`
};
