import { NOISE } from '../utils/backdropShaders.js';

// Granulasi fotosfer dengan lapisan plasma yang berubah perlahan.
export const sunSurface = /* glsl */`
varying vec3 vObj;
varying vec3 vN;
varying vec3 vWorldPos;
uniform float uTime;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float field = fbm(6.0 * p + uTime * .025);
  float plasma = fbm(p * 18.0 + field * 3.0 + uTime * .05);
  float grain = n3(80.0 * p + 3.0 * plasma);
  float hot = smoothstep(.60, 1.05, field * .6 + plasma + grain * .2);
  vec3 color = mix(vec3(1.4, .42, .045), vec3(4., 2.35, .85), hot);
  float edge = 1. - max(0., dot(normalize(vN), normalize(cameraPosition - vWorldPos)));
  gl_FragColor = vec4(color + vec3(2., 1.3, .5) * pow(edge, 3.), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export const haloFragment = /* glsl */`
varying vec2 vUv;
uniform float uTime;
${NOISE}
void main() {
  vec2 p = (vUv - .5) * 10.;
  float r = length(p);
  float d = max(0., r - 1.);
  vec2 dir = p / max(.001, r);
  float rays = fbm3(vec3(dir * 20., uTime * .08 + d)) * 2. - 1.;
  float light = exp(-d * 8.) * (.85 + .6 * rays) + .32 * exp(-d * 1.4);
  light *= smoothstep(.95, 1.01, r) * (1. - smoothstep(3., 5., r));
  gl_FragColor = vec4(1., .71, .38, light);
}`;

// Proyeksikan debu di bidang orbit, dengan kedalaman di belakang benda padat.
export const dustVertex = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = vec2(uv.x, 1. - uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  gl_Position.z = gl_Position.w;
}`;

// Bayangan mengikuti arah tiap planet dari Matahari.
export const dustFragment = /* glsl */`
varying vec2 vUv;
uniform float uTime;
uniform vec3 uPlanets[8]; // posisi x,z dan radius
${NOISE}
void main() {
  vec2 p = (vUv - .5) * 52.;
  float r = length(p);
  if (r > 25. || r < 1.) discard;
  vec2 dir = p / r;
  float turn = .16 * r + .02 * uTime;
  vec2 flow = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * dir;
  float haze = fbm3(vec3(flow * 4., r * .8)) - .5;
  float streaks = fbm(vec3(flow * 6., r * 6.8 + haze * 3.)) - .5;
  float dust = .48 + .72 * haze + .55 * streaks + .032 * sin(r * 57. + streaks * 4.);
  float shadow = 0.;
  for (int i = 0; i < 8; i++) {
    vec3 planet = uPlanets[i];
    float along = dot(planet.xy, dir);
    float behind = r - along;
    float across = abs(dot(planet.xy, vec2(-dir.y, dir.x)));
    float width = planet.z + .07 * behind;
    if (along > 0. && behind > 0.) {
      float cone = 1. - smoothstep(.18 * width, 1.32 * width, across);
      shadow = max(shadow, cone * exp(-behind * .17));
    }
  }
  float intensity = (1. - smoothstep(5., 25., r)) * exp(-r * .065);
  vec3 color = mix(vec3(.54,.53,.57), vec3(1.,.75,.46), exp(-r * .105));
  gl_FragColor = vec4(color, clamp(dust * intensity * 1.65 * (1. - shadow * .94), 0., .95));
}`;
