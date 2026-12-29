import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BELT, PLANETS } from '../data/solarSystem.js';
import { DEG, TAU } from './util.js';
import { CORONA_VS, SUN_VS } from './shaders.js';
import { texturedPlanet } from './system.js';
import { NOISE_SIZE, noiseRGBA } from '../utils/noise.js';
import { dustVertex, dustFragment, haloFragment, sunSurface } from './solarShaders.js';

// Komposisi awal untuk Merkurius sampai Neptunus. Skala dipadatkan agar
// planet dalam dan luar terlihat bersama, termasuk di layar ponsel.
const distances = [3.6, 4.9, 6.3, 7.7, 10.4, 13.7, 16.4, 18.4];
const radii = [.16, .29, .32, .23, .87, .71, .44, .41];
const phases = [-.18, .24, -.32, .19, -.04, .09, .14, .19];
const sunRadius = 2.05;
const viewDistance = 65;

export function createSolarSimulation(surface, system, models, sky) {
  const scene = new THREE.Scene();
  scene.background = sky;
  scene.backgroundIntensity = .38;
  const camera = new THREE.PerspectiveCamera(24, 1, .1, 180);
  const controls = new OrbitControls(camera, surface);
  controls.enablePan = false;
  controls.minDistance = 26;
  controls.maxDistance = 102;
  controls.maxPolarAngle = 83 * DEG;
  controls.rotateSpeed = .55;
  let dirty = true;
  const invalidate = () => { dirty = true; };
  controls.addEventListener('change', invalidate);
  window.addEventListener('resize', invalidate);

  const time = { value: 0 };
  const noise = new THREE.DataTexture(noiseRGBA(), NOISE_SIZE, NOISE_SIZE);
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.needsUpdate = true;
  const uniforms = { uTime: time, uNoise: { value: noise } };
  const sunPos = { value: new THREE.Vector3() };
  const sunColor = { value: new THREE.Color('#fff1df').multiplyScalar(1.65) };
  const orbits = new THREE.Group();
  orbits.visible = false;
  scene.add(orbits);
  const orbitMaterial = new THREE.LineBasicMaterial({
    color: '#ffe5ba', opacity: .36, transparent: true, depthWrite: false,
  });

  // Geometri GLB, langit, dan tekstur tetap milik game. Hanya material dan
  // geometri buatan simulasi yang dibuang ketika kembali ke menu Jeda.
  const sun = new THREE.Mesh(system.byId.matahari.mesh.geometry, new THREE.ShaderMaterial({
    vertexShader: SUN_VS, fragmentShader: sunSurface, uniforms,
  }));
  sun.scale.setScalar(sunRadius);
  const plane = new THREE.PlaneGeometry(1, 1);
  const halo = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    vertexShader: CORONA_VS, fragmentShader: haloFragment, uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.setScalar(sunRadius * 10);
  halo.renderOrder = 2;
  const shadows = radii.map(radius => new THREE.Vector3(0, 0, radius));
  const dust = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    vertexShader: dustVertex, fragmentShader: dustFragment,
    uniforms: { ...uniforms, uPlanets: { value: shadows } },
    transparent: true, depthWrite: false,
  }));
  dust.rotation.x = -Math.PI / 2;
  dust.scale.setScalar(52);
  dust.renderOrder = -2;
  const belt = system.belt.clone();
  belt.scale.setScalar(9 / ((BELT.inner + BELT.outer) / 2));
  scene.add(sun, halo, dust, belt, new THREE.PointLight('#ffe0b9', 2.5, 0, 0));

  const bodies = PLANETS.map((planet, i) => {
    const radius = radii[i];
    const distance = distances[i];
    const axis = new THREE.Group();
    axis.rotation.z = planet.tilt * DEG;
    scene.add(axis);
    const points = new THREE.EllipseCurve(0, 0, distance, distance).getPoints(256);
    const path = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), orbitMaterial);
    path.rotation.x = -Math.PI / 2;
    path.renderOrder = -1;
    orbits.add(path);

    // Selama GLB masih di antrean pemuatan game, pakai planet prosedural
    // dengan uniform tersendiri agar waktu dan bayangannya independen.
    const source = system.byId[planet.id];
    let spin;
    let ring;
    function useModel(model) {
      invalidate();
      if (spin) {
        axis.remove(spin);
        spin.material.dispose();
      }
      if (ring) {
        axis.remove(ring);
        ring.material.dispose();
      }
      const { ringInner, ringOuter } = model.userData;
      spin = texturedPlanet(model, {
        sunPos, sunColor, center: axis.position, R: radius, ringN: source.ringN,
        ring: ringOuter ? { inner: ringInner, outer: ringOuter, seed: planet.ring?.seed } : null,
        atmo: new THREE.Color(planet.atmo).multiplyScalar(planet.atmoStr ? 1 : 0),
      });
      spin.scale.setScalar(radius);
      axis.add(spin);
    }
    if (models[planet.id]) {
      useModel(models[planet.id]);
    } else {
      spin = source.spinMesh.clone(false);
      spin.material = source.spinMesh.material.clone();
      spin.scale.setScalar(radius);
      Object.assign(spin.material.uniforms, { uTime: time, uSunColor: sunColor, uRadius: { value: radius } });
      axis.add(spin);
      if (source.ringMesh) {
        ring = source.ringMesh.clone(false);
        ring.material = source.ringMesh.material.clone();
        ring.scale.setScalar(radius / source.radius);
        const inner = planet.ring.inner * radius;
        const outer = planet.ring.outer * radius;
        Object.assign(ring.material.uniforms, {
          uCenter: { value: axis.position }, uPR: { value: radius }, uSunColor: sunColor,
          uIn: { value: inner }, uOut: { value: outer },
        });
        spin.material.uniforms.uRingIn.value = inner;
        spin.material.uniforms.uRingOut.value = outer;
        axis.add(ring);
      }
    }

    const orbitRate = TAU / (32 * Math.cbrt(planet.periodYears));
    const spinRate = TAU / (12 * Math.pow(planet.rotationDays, .3));
    return {
      position: axis.position,
      margin: radius * (planet.ring?.outer || 1),
      update(t) {
        if (spin.isMesh && models[planet.id]) useModel(models[planet.id]);
        const angle = phases[i] + t * orbitRate;
        axis.position.set(distance * Math.cos(angle), 0, -distance * Math.sin(angle));
        spin.rotation.y = source.spinPhase0 + t * spinRate;
        shadows[i].set(axis.position.x, axis.position.z, radius);
      },
    };
  });

  let portrait;
  function resetView() {
    portrait = surface.clientHeight > surface.clientWidth;
    if (portrait) camera.position.set(.17, 1, .04);
    else camera.position.set(0, .47, 1);
    camera.position.setLength(viewDistance);
    controls.update();
  }
  function reset() {
    invalidate();
    time.value = 0;
    resetView();
  }
  reset();

  // Sesuaikan bingkai dengan posisi planet. Jarak kamera dari OrbitControls
  // tetap mengatur zoom pengguna, termasuk saat gerakan orbit dijeda.
  const point = new THREE.Vector3();
  function frameScene() {
    const width = surface.clientWidth, height = surface.clientHeight;
    if (!width || !height) return;
    if (portrait !== (height > width)) resetView();
    camera.updateMatrixWorld();
    const zoomOffset = viewDistance - camera.position.length();
    let left = -sunRadius, right = sunRadius, top = sunRadius, bottom = -sunRadius;
    for (const body of bodies) {
      point.copy(body.position).applyMatrix4(camera.matrixWorldInverse);
      const scale = viewDistance / (zoomOffset - point.z);
      left = Math.min(left, (point.x - body.margin) * scale);
      right = Math.max(right, (point.x + body.margin) * scale);
      bottom = Math.min(bottom, (point.y - body.margin) * scale);
      top = Math.max(top, (point.y + body.margin) * scale);
    }
    const room = Math.max(height * .48, height - 210);
    const unitsPerPixel = Math.max((right - left) / (width * .86), (top - bottom) / room, 13 / width);
    camera.fov = 2 * Math.atan(height * unitsPerPixel / (2 * viewDistance)) / DEG;
    camera.setViewOffset(width, height, (left + right) / (2 * unitsPerPixel), -(top + bottom) / (2 * unitsPerPixel), width, height);
    halo.quaternion.copy(camera.quaternion);
  }

  return {
    scene, camera, reset, speed: 1,
    showOrbits(visible) {
      orbits.visible = visible;
      invalidate();
    },
    update(dt) {
      time.value += dt * this.speed;
      const t = time.value;
      // Mulai perlahan agar susunan awal sempat terlihat.
      const elapsed = t - 3 * (1 - Math.exp(-t / 3));
      for (const body of bodies) body.update(elapsed);
      if (!dirty && !this.speed) return false;
      dirty = false;
      belt.rotation.y = elapsed * .12;
      sun.rotation.y = t * .044;
      frameScene();
      return true;
    },
    dispose() {
      window.removeEventListener('resize', invalidate);
      controls.dispose();
      noise.dispose();
      belt.dispose();
      scene.remove(belt);
      scene.traverse(object => object.material?.dispose());
      for (const path of orbits.children) path.geometry.dispose();
      plane.dispose();
    },
  };
}
