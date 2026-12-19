'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createFrameStepDownGuard } from '@/lib/motion-tier';
import type { SeasonId, ThemeMode } from '@/lib/types';

interface ThreeSeasonalSceneProps {
  season: SeasonId;
  theme?: ThemeMode;
}

interface ParticleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  phase: number;
  driftAmp: number;
  driftFreq: number;
}

let cachedSoftwareGl: boolean | null = null;

function probeLowPowerDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true;
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 8;
  const mem = typeof (navigator as Navigator & { deviceMemory?: number }).deviceMemory === 'number'
    ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory!
    : 8;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return reduced || cores <= 4 || mem <= 4;
}

function probeSoftwareWebGL(): boolean {
  if (cachedSoftwareGl !== null) return cachedSoftwareGl;
  if (probeLowPowerDevice()) {
    cachedSoftwareGl = true;
    return true;
  }
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa Offscreen|Intel\(R\) HD Graphics|Intel\(R\) UHD Graphics 6|Mali-4|Adreno 3/i.test(gpu);
    return cachedSoftwareGl;
  } catch {
    cachedSoftwareGl = true;
    return true;
  }
}

function normalizeForMerge(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIndexed = g.index ? g.toNonIndexed() : g;
  if (!nonIndexed.getAttribute('normal')) {
    nonIndexed.computeVertexNormals();
  }
  // Remove UV attribute if present so all merged parts share identical attributes
  if (nonIndexed.getAttribute('uv')) {
    nonIndexed.deleteAttribute('uv');
  }
  return nonIndexed;
}

/**
 * Realistic 6-arm branched dendritic crystalline snowflake (central hexagonal plate + 6 primary arms + 12 side chevrons).
 */
function createDendriticSnowflakeGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Central crystalline hexagonal core plate
  const core = new THREE.CylinderGeometry(0.11, 0.11, 0.045, 6);
  core.rotateX(Math.PI / 2);
  parts.push(normalizeForMerge(core));

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;

    // Primary faceted radial crystal arm
    const arm = new THREE.BoxGeometry(0.036, 0.42, 0.032);
    arm.translate(0, 0.22, 0);
    arm.rotateZ(angle);
    parts.push(normalizeForMerge(arm));

    // Tip diamond crystal
    const tip = new THREE.OctahedronGeometry(0.048, 0);
    tip.scale(0.85, 1.35, 0.55);
    tip.translate(0, 0.43, 0);
    tip.rotateZ(angle);
    parts.push(normalizeForMerge(tip));

    // Inner & outer paired dendritic side branches at ±52°
    for (const [dist, len] of [
      [0.2, 0.16],
      [0.32, 0.11],
    ] as const) {
      for (const side of [-1, 1]) {
        const branch = new THREE.BoxGeometry(0.024, len, 0.024);
        branch.translate(0, len * 0.5, 0);
        branch.rotateZ(side * 0.92);
        branch.translate(0, dist, 0);
        branch.rotateZ(angle);
        parts.push(normalizeForMerge(branch));
      }
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    return new THREE.OctahedronGeometry(0.32, 0);
  }
  merged.center();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Realistic doubly-terminated hexagonal quartz / frost ice crystal prism.
 */
function createHexIceCrystalGeometry(): THREE.BufferGeometry {
  const shaft = new THREE.CylinderGeometry(0.12, 0.12, 0.44, 6, 1, false);
  const topCap = new THREE.ConeGeometry(0.12, 0.22, 6);
  topCap.translate(0, 0.33, 0);
  const botCap = new THREE.ConeGeometry(0.12, 0.22, 6);
  botCap.rotateX(Math.PI);
  botCap.translate(0, -0.33, 0);

  // Subtle side crystal sprout for organic frost cluster realism
  const sideSprout = new THREE.CylinderGeometry(0.055, 0.07, 0.24, 6);
  sideSprout.rotateZ(0.68);
  sideSprout.translate(0.12, 0.05, 0.04);

  const parts = [shaft, topCap, botCap, sideSprout].map(normalizeForMerge);
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!merged) {
    return new THREE.OctahedronGeometry(0.24, 0);
  }
  merged.center();
  merged.computeVertexNormals();
  return merged;
}

/**
 * Organic 3D curved maple leaf with stem & natural aerodynamic camber (never a flat silhouette).
 */
function createCurvedMapleLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.44); // Petiole stem base
  shape.lineTo(0.018, -0.22);
  shape.lineTo(0.24, -0.26);
  shape.lineTo(0.16, -0.11);
  shape.lineTo(0.38, -0.02);
  shape.lineTo(0.24, 0.08);
  shape.lineTo(0.33, 0.22);
  shape.lineTo(0.14, 0.18);
  shape.lineTo(0.17, 0.36);
  shape.lineTo(0.06, 0.27);
  shape.lineTo(0, 0.46); // Central apex
  shape.lineTo(-0.06, 0.27);
  shape.lineTo(-0.17, 0.36);
  shape.lineTo(-0.14, 0.18);
  shape.lineTo(-0.33, 0.22);
  shape.lineTo(-0.24, 0.08);
  shape.lineTo(-0.38, -0.02);
  shape.lineTo(-0.16, -0.11);
  shape.lineTo(-0.24, -0.26);
  shape.lineTo(-0.018, -0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.016,
    curveSegments: 2,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });

  // Apply natural parabolic 3D cup & subtle twist along vertices for lifelike leaf volume
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const cup = (x * x * 0.55) + (y * y * 0.22) + Math.sin(x * 6) * 0.018;
    pos.setZ(i, z + cup);
  }
  pos.needsUpdate = true;
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Secondary organic curved autumn oak/birch leaf geometry.
 */
function createCurvedAutumnOakLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.36);
  shape.bezierCurveTo(0.04, -0.22, 0.22, -0.14, 0.2, 0.02);
  shape.bezierCurveTo(0.24, 0.14, 0.12, 0.28, 0, 0.38);
  shape.bezierCurveTo(-0.12, 0.28, -0.24, 0.14, -0.2, 0.02);
  shape.bezierCurveTo(-0.22, -0.14, -0.04, -0.22, 0, -0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.005,
    bevelThickness: 0.005,
  });

  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setZ(i, z + x * x * 0.65 - y * 0.08);
  }
  pos.needsUpdate = true;
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

function createCurvedPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.26);
  shape.bezierCurveTo(0.22, -0.14, 0.24, 0.14, 0.04, 0.28);
  shape.lineTo(0, 0.19);
  shape.lineTo(-0.04, 0.28);
  shape.bezierCurveTo(-0.24, 0.14, -0.22, -0.14, 0, -0.26);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    curveSegments: 4,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z + x * x * 0.5);
  }
  pos.needsUpdate = true;
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

const HALF_W = 10.5;
const HALF_H = 6.8;

function seedRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function initStates(
  count: number,
  rising: boolean,
  baseScaleMin: number,
  baseScaleMax: number,
): ParticleState[] {
  const list: ParticleState[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: seedRange(-HALF_W, HALF_W),
      y: seedRange(-HALF_H, HALF_H),
      z: seedRange(-4.5, 4.2),
      vx: seedRange(-0.24, 0.24),
      vy: rising ? seedRange(0.42, 0.92) : -seedRange(0.65, 1.45),
      vz: seedRange(-0.08, 0.08),
      rx: seedRange(0, Math.PI * 2),
      ry: seedRange(0, Math.PI * 2),
      rz: seedRange(0, Math.PI * 2),
      vrx: seedRange(-1.15, 1.15),
      vry: seedRange(-1.35, 1.35),
      vrz: seedRange(-0.95, 0.95),
      scale: seedRange(baseScaleMin, baseScaleMax),
      phase: seedRange(0, Math.PI * 2),
      driftAmp: seedRange(0.4, 1.05),
      driftFreq: seedRange(0.55, 1.3),
    });
  }
  return list;
}

export function ThreeSeasonalScene({ season, theme = 'dark' }: ThreeSeasonalSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const seasonRef = useRef<SeasonId>(season);
  const themeRef = useRef<ThemeMode>(theme);
  const rebuildFnRef = useRef<((nextSeason: SeasonId, nextTheme: ThemeMode) => void) | null>(null);

  useEffect(() => {
    seasonRef.current = season;
    themeRef.current = theme;
    if (rebuildFnRef.current) {
      rebuildFnRef.current(season, theme);
    }
  }, [season, theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === 'undefined') return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const isSoftwareGl = probeSoftwareWebGL();
    // Subtle, gentle seasonal particle density for smooth performance and clean readability
    const primaryCount = 14;
    const secondaryCount = 5;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
    } catch {
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    // Cap pixel ratio to 1 for buttery smoothness on laptops & older GPUs
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.setAttribute('data-testid', 'three-seasonal-canvas');
    canvas.setAttribute('data-season', seasonRef.current);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.pointerEvents = 'none';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);
    renderer.setSize(width, height, false);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 45);
    camera.position.set(0, 0, 14);

    // Lightweight studio ambient + directional lighting (skips heavy RoomEnvironment PMREM bake for old PCs)
    const envRT: { dispose: () => void } = { dispose: () => {} };

    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 1.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 2.2);
    keyLight.position.set(6, 9, 8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-7, -4, 5);
    scene.add(rimLight);

    const particleGroup = new THREE.Group();
    scene.add(particleGroup);

    let seasonDisposables: Array<{ dispose: () => void }> = [];
    let primaryMesh: THREE.InstancedMesh | null = null;
    let secondaryMesh: THREE.InstancedMesh | null = null;
    let primaryStates: ParticleState[] = [];
    let secondaryStates: ParticleState[] = [];
    let isRising = false;

    const dummy = new THREE.Object3D();
    const colorTmp = new THREE.Color();

    const stepInstances = (
      mesh: THREE.InstancedMesh,
      states: ParticleState[],
      elapsed: number,
      dt: number,
    ) => {
      for (let i = 0; i < states.length; i++) {
        const s = states[i];
        s.x += (s.vx + Math.sin(elapsed * s.driftFreq + s.phase) * s.driftAmp * 0.52) * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        s.rx += s.vrx * dt;
        s.ry += s.vry * dt;
        s.rz += s.vrz * dt;

        if (!isRising && s.y < -HALF_H) {
          s.y = HALF_H;
          s.x = seedRange(-HALF_W, HALF_W);
        } else if (isRising && s.y > HALF_H) {
          s.y = -HALF_H;
          s.x = seedRange(-HALF_W, HALF_W);
        }
        if (s.x > HALF_W + 1) s.x = -HALF_W;
        if (s.x < -HALF_W - 1) s.x = HALF_W;

        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(s.rx, s.ry, s.rz);
        dummy.scale.setScalar(s.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    const rebuildSeasonMeshes = (activeSeason: SeasonId, activeTheme: ThemeMode) => {
      for (const d of seasonDisposables) {
        try {
          d.dispose();
        } catch {
          /* ignore */
        }
      }
      seasonDisposables = [];
      particleGroup.clear();
      primaryMesh = null;
      secondaryMesh = null;
      primaryStates = [];
      secondaryStates = [];

      const isLight = activeTheme === 'light';
      isRising = activeSeason === 'summer';
      canvas.setAttribute('data-season', activeSeason);

      renderer.toneMappingExposure = isLight ? 1.02 : 1.15;
      hemiLight.color.setHex(
        activeSeason === 'winter'
          ? 0xe0f2fe
          : activeSeason === 'spring'
            ? 0xfce7f3
            : activeSeason === 'summer'
              ? 0xfef3c7
              : 0xffedd5,
      );
      hemiLight.groundColor.setHex(isLight ? 0x94a3b8 : 0x0f172a);
      keyLight.color.setHex(
        activeSeason === 'winter' ? 0xe0f2fe : activeSeason === 'summer' ? 0xfbbf24 : 0xffffff,
      );
      rimLight.color.setHex(
        activeSeason === 'winter' ? 0x38bdf8 : activeSeason === 'autumn' ? 0xea580c : 0xf472b6,
      );

      if (activeSeason === 'winter') {
        const flakeGeo = createDendriticSnowflakeGeometry();
        const flakeMat = new THREE.MeshStandardMaterial({
          color: isLight ? 0x0284c7 : 0xf0f9ff,
          emissive: isLight ? 0x0ea5e9 : 0x7dd3fc,
          emissiveIntensity: isLight ? 0.22 : 0.34,
          roughness: 0.14,
          metalness: 0.26,
          envMapIntensity: 1.45,
          transparent: true,
          opacity: isLight ? 0.56 : 0.64,
        });
        primaryMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, primaryCount);
        seasonDisposables.push(flakeGeo, flakeMat);

        for (let i = 0; i < primaryCount; i++) {
          colorTmp.setHex(i % 3 === 0 ? 0xffffff : i % 3 === 1 ? 0xbae6fd : 0x7dd3fc);
          primaryMesh.setColorAt(i, colorTmp);
        }
        if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
        particleGroup.add(primaryMesh);
        primaryStates = initStates(primaryCount, false, 0.3, 0.56);

        const crystalGeo = createHexIceCrystalGeometry();
        const crystalMat = new THREE.MeshStandardMaterial({
          color: isLight ? 0x0284c7 : 0xbae6fd,
          emissive: 0x0284c7,
          emissiveIntensity: isLight ? 0.16 : 0.24,
          roughness: 0.08,
          metalness: 0.38,
          envMapIntensity: 1.4,
          transparent: true,
          opacity: isLight ? 0.45 : 0.52,
        });
        secondaryMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, secondaryCount);
        seasonDisposables.push(crystalGeo, crystalMat);
        for (let i = 0; i < secondaryCount; i++) {
          colorTmp.setHex(i % 2 === 0 ? 0xe0f2fe : 0x38bdf8);
          secondaryMesh.setColorAt(i, colorTmp);
        }
        if (secondaryMesh.instanceColor) secondaryMesh.instanceColor.needsUpdate = true;
        particleGroup.add(secondaryMesh);
        secondaryStates = initStates(secondaryCount, false, 0.34, 0.62);
      } else if (activeSeason === 'spring') {
        const petalGeo = createCurvedPetalGeometry();
        const petalMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xf472b6,
          emissiveIntensity: 0.18,
          roughness: 0.34,
          metalness: 0.05,
          transparent: true,
          opacity: 0.88,
        });
        primaryMesh = new THREE.InstancedMesh(petalGeo, petalMat, primaryCount);
        seasonDisposables.push(petalGeo, petalMat);
        for (let i = 0; i < primaryCount; i++) {
          colorTmp.setHex(i % 3 === 0 ? 0xf9a8d4 : i % 3 === 1 ? 0xfce7f3 : 0xf472b6);
          primaryMesh.setColorAt(i, colorTmp);
        }
        if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
        particleGroup.add(primaryMesh);
        primaryStates = initStates(primaryCount, false, 0.55, 1.05);
      } else if (activeSeason === 'summer') {
        const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
        const orbMat = new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.92,
          roughness: 0.16,
          metalness: 0.22,
          transparent: true,
          opacity: 0.9,
        });
        primaryMesh = new THREE.InstancedMesh(orbGeo, orbMat, primaryCount);
        seasonDisposables.push(orbGeo, orbMat);
        particleGroup.add(primaryMesh);
        primaryStates = initStates(primaryCount, true, 0.5, 1.15);
      } else {
        // Autumn: Curved 3D Maple Leaves + Secondary Curved Oak/Birch Leaves
        const mapleGeo = createCurvedMapleLeafGeometry();
        const mapleMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0x9a3412,
          emissiveIntensity: 0.18,
          roughness: 0.44,
          metalness: 0.08,
          transparent: true,
          opacity: 0.92,
        });
        primaryMesh = new THREE.InstancedMesh(mapleGeo, mapleMat, primaryCount);
        seasonDisposables.push(mapleGeo, mapleMat);
        for (let i = 0; i < primaryCount; i++) {
          colorTmp.setHex(i % 4 === 0 ? 0xea580c : i % 4 === 1 ? 0xd97706 : i % 4 === 2 ? 0xdc2626 : 0xb45309);
          primaryMesh.setColorAt(i, colorTmp);
        }
        if (primaryMesh.instanceColor) primaryMesh.instanceColor.needsUpdate = true;
        particleGroup.add(primaryMesh);
        primaryStates = initStates(primaryCount, false, 0.48, 0.94);

        const oakGeo = createCurvedAutumnOakLeafGeometry();
        const oakMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xb45309,
          emissiveIntensity: 0.16,
          roughness: 0.48,
          metalness: 0.06,
          transparent: true,
          opacity: 0.88,
        });
        secondaryMesh = new THREE.InstancedMesh(oakGeo, oakMat, secondaryCount);
        seasonDisposables.push(oakGeo, oakMat);
        for (let i = 0; i < secondaryCount; i++) {
          colorTmp.setHex(i % 2 === 0 ? 0xf59e0b : 0xc2410c);
          secondaryMesh.setColorAt(i, colorTmp);
        }
        if (secondaryMesh.instanceColor) secondaryMesh.instanceColor.needsUpdate = true;
        particleGroup.add(secondaryMesh);
        secondaryStates = initStates(secondaryCount, false, 0.44, 0.86);
      }

      if (primaryMesh) stepInstances(primaryMesh, primaryStates, 0, 0);
      if (secondaryMesh) stepInstances(secondaryMesh, secondaryStates, 0, 0);
    };

    rebuildSeasonMeshes(seasonRef.current, themeRef.current);
    rebuildFnRef.current = rebuildSeasonMeshes;

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth || window.innerWidth);
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let disposed = false;
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let contextLost = false;
    let lastTime = performance.now();

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            if (!sync) {
              timerId = setTimeout(cb, 260);
              return;
            }
            const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              timerId = setTimeout(poll, 32);
            } else {
              gl.deleteSync(sync);
              timerId = setTimeout(cb, 260);
            }
          };
          timerId = setTimeout(poll, 32);
          return;
        }
      } catch {
        /* fallback timer below */
      }
      timerId = setTimeout(cb, 260);
    };

    const stepGuard = createFrameStepDownGuard({
      slowThresholdMs: 28,
      consecutiveLimit: 12,
      initialLite: false,
    });
    let lastDrawMs = 0;

    const tick = () => {
      if (disposed) return;
      if (contextLost || document.hidden) {
        timerId = setTimeout(tick, 320);
        return;
      }

      const now = performance.now();
      const shouldSkip = !isSoftwareGl && stepGuard.isLite() && now - lastDrawMs < 32;
      if (!shouldSkip) {
        const dt = Math.min(isSoftwareGl ? 0.16 : 0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        lastDrawMs = now;
        const elapsed = now / 1000;

        if (!reducedMotion) {
          if (primaryMesh) stepInstances(primaryMesh, primaryStates, elapsed, dt);
          if (secondaryMesh) stepInstances(secondaryMesh, secondaryStates, elapsed, dt * 0.78);
        }

        const renderStart = performance.now();
        renderer.render(scene, camera);
        if (!isSoftwareGl) {
          stepGuard.recordFrameDuration(performance.now() - renderStart);
        }
      }

      if (reducedMotion) return;

      // Native 60fps on capable GPUs; automatic step-down only for slow or software-WebGL hardware
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (probeLowPowerDevice()) {
      // Skip continuous WebGL loop entirely on low-core / low-memory machines; static CSS gradients remain active
      return () => {
        disposed = true;
        rebuildFnRef.current = null;
        resizeObserver.disconnect();
        envRT.dispose();
        renderer.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    }

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      rebuildFnRef.current = null;
      resizeObserver.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      for (const d of seasonDisposables) {
        try {
          d.dispose();
        } catch {
          /* ignore */
        }
      }
      envRT.dispose();
      renderer.dispose();
      try {
        renderer.getContext().getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        /* ignore */
      }
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="three-seasonal-wrapper"
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
    />
  );
}
