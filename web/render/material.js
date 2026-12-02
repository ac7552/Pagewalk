// One cheap material for nearly everything: light is worked out once per corner of each
// triangle instead of once per pixel. Without a graphics card every pixel is drawn by the
// processor, so this is what keeps a full scene smooth. It reads three.js's own lights and fog,
// so the sky, sun, fires and lamps light it as they would any other material.

import * as THREE from '../vendor/three.module.min.js';

const vertexShader = /* glsl */ `
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>

uniform vec3 ambientLightColor;
#if NUM_HEMI_LIGHTS > 0
  struct HemiLight { vec3 direction; vec3 skyColor; vec3 groundColor; };
  uniform HemiLight hemisphereLights[ NUM_HEMI_LIGHTS ];
#endif
#if NUM_DIR_LIGHTS > 0
  struct DirLight { vec3 direction; vec3 color; };
  uniform DirLight directionalLights[ NUM_DIR_LIGHTS ];
#endif
#if NUM_POINT_LIGHTS > 0
  struct PtLight { vec3 position; vec3 color; float distance; float decay; };
  uniform PtLight pointLights[ NUM_POINT_LIGHTS ];
#endif
uniform float wrap;
varying vec3 vLight;

float facing(float d) {
  #ifdef DOUBLE_SIDED
    return abs(d);
  #else
    return max((d + wrap) / (1.0 + wrap), 0.0);
  #endif
}

void main() {
  #include <color_vertex>
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  vec3 n = normalize(transformedNormal);
  vec3 light = ambientLightColor;
  #if NUM_HEMI_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
      float up = dot(n, hemisphereLights[ i ].direction) * 0.5 + 0.5;
      light += mix(hemisphereLights[ i ].groundColor, hemisphereLights[ i ].skyColor, up);
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_DIR_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
      light += directionalLights[ i ].color * facing(dot(n, directionalLights[ i ].direction));
    }
    #pragma unroll_loop_end
  #endif
  #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      {
        // braces: three.js unrolls this loop, and each copy needs its own names
        vec3 toLight = pointLights[ i ].position - mvPosition.xyz;
        float d = length(toLight);
        float fade = 1.0 / max(pow(d, pointLights[ i ].decay), 0.01);
        if (pointLights[ i ].distance > 0.0) fade *= pow2(saturate(1.0 - pow4(d / pointLights[ i ].distance)));
        light += pointLights[ i ].color * fade * facing(dot(n, toLight / max(d, 0.0001)));
      }
    }
    #pragma unroll_loop_end
  #endif
  vLight = light * RECIPROCAL_PI;
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
#include <common>
#include <color_pars_fragment>
#include <fog_pars_fragment>
uniform float opacity;
uniform vec3 tint;
varying vec3 vLight;
void main() {
  vec3 base = tint;
  #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
    base *= vColor.rgb;
  #endif
  gl_FragColor = vec4(base * vLight, opacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// wrap: how far light reaches round the dark side (0 = hard, 0.5 = soft, like leaves and cloth)
export function litMaterial({ colour = '#ffffff', vertexColors = true, transparent = false, opacity = 1, side = THREE.FrontSide, depthWrite = true, wrap = 0.25 } = {}) {
  const m = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.lights,
      THREE.UniformsLib.fog,
      { opacity: { value: opacity }, tint: { value: new THREE.Color(colour) }, wrap: { value: wrap } },
    ]),
    vertexShader,
    fragmentShader,
    lights: true,
    fog: true,
    vertexColors,
    transparent,
    side,
    depthWrite,
  });
  m.isLit = true;
  return m;
}
