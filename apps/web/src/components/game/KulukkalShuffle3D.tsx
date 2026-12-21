"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createPortal } from "react-dom";
import { SkipForward } from "lucide-react";
import type { PublicPlayerInfo } from "@raja-rani/shared";
import { HALL, seatPlayers, type HallMode } from "@/components/hall/seating";
import { sounds } from "@/lib/soundEffects";
import { BrassBowlToss3D } from "./BrassBowlToss3D";

export interface KulukkalSeat {
  userId: string;
  username: string;
}

export interface KulukkalShuffle3DProps {
  round: number;
  seed: number;
  durationMs: number;
  /** Server-measured time left when the state arrived; keeps every client in step. */
  remainingMs: number;
  seats: KulukkalSeat[];
  /** Which painting of the hall we are playing on: the 3D table is matched to it. */
  mode: HallMode;
  /** Court size, so chits fly to the same sofas the players sit on. */
  courtSize: number;
  myUserId?: string;
  onDone: () => void;
}

// --- Timeline (fractions of the whole kulukkal) --------------------------------
const GATHER_END = 0.14;
const SHAKE_END = 0.58;
const TOSS_END = 0.7;
const DEAL_END = 0.9;

const TABLE_RADIUS = 4.3;

// --- Small math helpers ------------------------------------------------------
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutBack = (t: number) => {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const bezier = (out: THREE.Vector3, a: THREE.Vector3, c: THREE.Vector3, b: THREE.Vector3, t: number) => {
  const u = 1 - t;
  out.set(
    u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    u * u * a.z + 2 * u * t * c.z + t * t * b.z
  );
  return out;
};

function phaseCaption(p: number): string {
  if (p < GATHER_END) return "Gathering the chits into the brass uruli…";
  if (p < SHAKE_END) return "Kulukkal! Shaking the bowl…";
  if (p < TOSS_END) return "Tossing the chits high!";
  if (p < DEAL_END) return "The chits fly to every seat of the court…";
  return "Pick up your chit!";
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (canvas.getContext("webgl2") || canvas.getContext("webgl")));
  } catch {
    return false;
  }
}

/**
 * Fits a camera to the table in the painting, so the 3D bowl and chits stand on the real table top.
 * Solves distance and tilt from the ellipse the round table makes, then shifts the lens to centre it.
 */
function matchCameraToTable(camera: THREE.PerspectiveCamera, mode: HallMode) {
  const { w, h, tableTop: t } = HALL[mode];
  const f = h / 2 / Math.tan((t.fov * Math.PI) / 360);
  let dist = (f * TABLE_RADIUS) / t.rx;
  let sin = t.ry / t.rx;
  let mid = 0;
  for (let k = 0; k < 60; k++) {
    const cos = Math.sqrt(1 - sin * sin);
    let rx = 0;
    for (let a = 0; a < 90; a++) {
      const th = (a / 90) * Math.PI * 2;
      rx = Math.max(rx, (f * TABLE_RADIUS * Math.cos(th)) / (dist - TABLE_RADIUS * Math.sin(th) * cos));
    }
    const near = (f * TABLE_RADIUS * sin) / (dist - TABLE_RADIUS * cos);
    const far = (f * TABLE_RADIUS * sin) / (dist + TABLE_RADIUS * cos);
    mid = (near - far) / 2;
    dist *= rx / t.rx;
    sin = Math.min(0.98, sin * (t.ry / ((near + far) / 2)));
  }
  camera.fov = t.fov;
  camera.aspect = w / h;
  camera.position.set(0, dist * sin, dist * Math.sqrt(1 - sin * sin));
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.projectionMatrix.elements[8] = -((2 * t.cx) / w - 1);
  camera.projectionMatrix.elements[9] = -(1 - (2 * (t.cy - mid)) / h);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld(true);
}

/** The spot on the table top under a point of the painting. */
function paintingToTable(camera: THREE.PerspectiveCamera, mode: HallMode, x: number, y: number) {
  const { w, h } = HALL[mode];
  const dir = new THREE.Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(camera.position);
  return camera.position.clone().addScaledVector(dir, -camera.position.y / dir.y);
}

// Canvas textures ---------------------------------------------------------------
/** Soft hammer marks for the brass. */
function makeHammeredTexture(rand: () => number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#808080";
  g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 900; i++) {
    const x = rand() * 1024;
    const y = rand() * 256;
    const r = 7 + rand() * 11;
    const d = g.createRadialGradient(x, y, 0, x, y, r);
    d.addColorStop(0, "rgba(60,60,60,0.5)");
    d.addColorStop(0.8, "rgba(170,170,170,0.22)");
    d.addColorStop(1, "rgba(128,128,128,0)");
    g.fillStyle = d;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Round, soft mote for the gold dust. */
function makeMoteTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, "rgba(255,255,255,1)");
  d.addColorStop(0.3, "rgba(255,240,200,0.6)");
  d.addColorStop(1, "rgba(255,220,150,0)");
  g.fillStyle = d;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function makeChitTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f7efdc";
  g.fillRect(0, 0, 256, 160);
  // Paper fibres
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(120, 90, 40, ${Math.random() * 0.08})`;
    g.fillRect(Math.random() * 256, Math.random() * 160, Math.random() * 18, 1);
  }
  // Creases catch the light
  [64, 128, 192].forEach((x) => {
    const d = g.createLinearGradient(x - 8, 0, x + 8, 0);
    d.addColorStop(0, "rgba(120,84,40,0)");
    d.addColorStop(0.5, "rgba(120,84,40,0.4)");
    d.addColorStop(0.55, "rgba(255,255,255,0.6)");
    d.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = d;
    g.fillRect(x - 8, 0, 16, 160);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// -----------------------------------------------------------------------------

export default function KulukkalShuffle3D({
  round,
  seed,
  durationMs,
  remainingMs,
  seats,
  myUserId,
  mode,
  courtSize,
  onDone,
}: KulukkalShuffle3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglOk] = useState(() => (typeof window === "undefined" ? true : supportsWebGL()));
  const [progress, setProgress] = useState(0);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // Animation clock is anchored once, when this round's kulukkal mounts
  const startRef = useRef<number | null>(null);
  if (startRef.current === null && typeof performance !== "undefined") {
    const elapsed = Math.max(0, durationMs - remainingMs);
    startRef.current = performance.now() - elapsed;
  }

  const seatKey = useMemo(() => seats.map((s) => `${s.userId}:${s.username}`).join("|"), [seats]);

  useEffect(() => {
    if (!webglOk) return;
    const mount = mountRef.current;
    if (!mount) return;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const motion = reduceMotion ? 0.35 : 1;
    const rand = mulberry32(seed || 1);
    const n = Math.max(1, seats.length);
    const myIndex = Math.max(0, seats.findIndex((s) => s.userId === myUserId));

    // ---------------- Renderer ----------------
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      onDoneRef.current();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
    matchCameraToTable(camera, mode);

    const disposables: Array<{ dispose: () => void }> = [envTex, pmrem];
    const track = <T extends { dispose: () => void }>(o: T) => {
      disposables.push(o);
      return o;
    };

    // The brass mirrors the painted hall around it
    let alive = true;
    new THREE.TextureLoader().load(HALL.wide.hall, (tex) => {
      if (alive) {
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        const hallEnv = pmrem.fromEquirectangular(tex).texture;
        disposables.push(hallEnv);
        scene.environment = hallEnv;
        scene.environmentIntensity = 2.1;
      }
      tex.dispose();
    });

    // ---------------- Lights: chandeliers above, lamps to either side ----------------
    scene.add(new THREE.HemisphereLight(0xfff0d8, 0x4a2414, 0.7));
    const key = new THREE.DirectionalLight(0xffdca8, 2.6);
    key.position.set(-2.5, 11, 2.5);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.radius = 7;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 1, far: 22 });
    scene.add(key);
    [-1, 1].forEach((side) => {
      const lamp = new THREE.PointLight(0xffd9a0, 20, 14, 1.8);
      lamp.position.set(side * 5, 3.2, -2.5);
      scene.add(lamp);
    });
    const bowlGlow = new THREE.PointLight(0xffcf8a, 0.4, 5, 1.5);
    bowlGlow.position.set(0, 1.6, 0);
    scene.add(bowlGlow);

    // Only shadows are drawn on the painted table
    const shade = new THREE.Mesh(
      track(new THREE.CircleGeometry(TABLE_RADIUS * 0.99, 96)),
      track(new THREE.ShadowMaterial({ color: 0x120300, opacity: 0.55 }))
    );
    shade.rotation.x = -Math.PI / 2;
    shade.receiveShadow = true;
    scene.add(shade);
    const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd0aa60, metalness: 1, roughness: 0.28 }));

    // ---------------- Brass uruli (bowl) ----------------
    const bowl = new THREE.Group();
    scene.add(bowl);
    const profile = [
      [0.0, 0.02], [0.55, 0.03], [0.95, 0.1], [1.25, 0.28], [1.45, 0.55], [1.55, 0.82],
      [1.66, 0.92], [1.68, 0.98], [1.6, 1.0], [1.47, 0.86], [1.37, 0.58], [1.18, 0.33],
      [0.88, 0.18], [0.45, 0.13], [0.0, 0.12],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const brassMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xc9a45c,
        metalness: 1,
        roughness: 0.24,
        bumpMap: track(makeHammeredTexture(rand)),
        bumpScale: 5,
        side: THREE.DoubleSide,
      })
    );
    const bowlMesh = new THREE.Mesh(track(new THREE.LatheGeometry(profile, 96)), brassMat);
    bowlMesh.castShadow = true;
    bowlMesh.receiveShadow = true;
    bowl.add(bowlMesh);
    const lip = new THREE.Mesh(track(new THREE.TorusGeometry(1.64, 0.045, 12, 96)), goldMat);
    lip.rotation.x = Math.PI / 2;
    lip.position.y = 0.97;
    bowl.add(lip);
    // Beaded band under the rim, as on temple brassware
    const beads = track(new THREE.InstancedMesh(track(new THREE.SphereGeometry(0.036, 10, 8)), goldMat, 72));
    const beadAt = new THREE.Matrix4();
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      beads.setMatrixAt(i, beadAt.makeTranslation(Math.cos(a) * 1.575, 0.78, Math.sin(a) * 1.575));
    }
    bowl.add(beads);
    // Ring handles on both sides
    [-1, 1].forEach((side) => {
      const handle = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.045, 12, 40)), goldMat);
      handle.position.set(side * 1.78, 0.86, 0);
      handle.rotation.y = Math.PI / 2;
      handle.castShadow = true;
      bowl.add(handle);
    });

    // ---------------- Landing spots: the rosettes in front of each sofa ----------------
    const sofas = seatPlayers(
      seats.map((s) => ({ ...s }) as unknown as PublicPlayerInfo),
      courtSize,
      myUserId
    );
    const landing = seats.map((s) => {
      const sofa = sofas.find((o) => o.player?.userId === s.userId)?.seat ?? 1;
      const { x, y } = HALL[mode].seats[sofa].rosette;
      return paintingToTable(camera, mode, x, y).setY(0.05);
    });
    const seatAngle = (i: number) => Math.atan2(landing[i].z, landing[i].x);
    const myGlow = new THREE.Mesh(
      track(new THREE.RingGeometry(0.42, 0.62, 48)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xffd873,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      )
    );
    myGlow.rotation.x = -Math.PI / 2;
    myGlow.position.copy(landing[myIndex] ?? new THREE.Vector3()).setY(0.012);
    scene.add(myGlow);

    // ---------------- Chits ----------------
    const chitTex = track(makeChitTexture());
    // A strip of paper folded over itself: two gently curled leaves and a wax seal
    const curledLeaf = (width: number, depth: number, curl: number) => {
      const geo = new THREE.BoxGeometry(width, 0.022, depth, 12, 1, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) / width;
        pos.setY(i, pos.getY(i) + curl * u * u * 0.24);
      }
      geo.computeVertexNormals();
      return track(geo);
    };
    const lowerLeaf = curledLeaf(0.5, 0.33, 0.5);
    const upperLeaf = curledLeaf(0.46, 0.31, 1);
    const sealGeo = track(new THREE.CylinderGeometry(0.062, 0.07, 0.026, 20));
    const sealMat = track(new THREE.MeshStandardMaterial({ color: 0x9c1424, roughness: 0.35 }));

    // Seat each chit flies to (purely visual: chits look identical)
    const order = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    interface ChitRig {
      mesh: THREE.Group;
      mat: THREE.MeshStandardMaterial;
      rest: THREE.Vector3; // inside the bowl, bowl-local
      restRot: THREE.Euler;
      from: THREE.Vector3; // gather start (world)
      phase: number;
      phase2: number;
      freq: number;
      freq2: number;
      hop: number;
      spin: THREE.Vector3;
      apex: THREE.Vector3;
      seat: number;
      dealDelay: number;
      finalYaw: number;
    }

    const chits: ChitRig[] = [];
    for (let i = 0; i < n; i++) {
      const mat = track(
        new THREE.MeshStandardMaterial({ map: chitTex, roughness: 0.85, emissive: new THREE.Color(0xfbbf24), emissiveIntensity: 0 })
      );
      const g = new THREE.Group();
      const lower = new THREE.Mesh(lowerLeaf, mat);
      const upper = new THREE.Mesh(upperLeaf, mat);
      upper.position.y = 0.032;
      upper.rotation.set(0, 0.1, 0.05);
      lower.castShadow = upper.castShadow = true;
      const seal = new THREE.Mesh(sealGeo, sealMat);
      seal.position.y = 0.055;
      g.add(lower, upper, seal);
      scene.add(g);

      const ra = rand() * Math.PI * 2;
      const rr = 0.15 + rand() * 0.6;
      const seat = order[i];
      const sa = seatAngle(seat);
      const from =
        round > 1
          ? landing[(seat + 1) % n].clone()
          : new THREE.Vector3((rand() - 0.5) * 3, 4.5 + rand() * 1.5, (rand() - 0.5) * 3);

      chits.push({
        mesh: g,
        mat,
        rest: new THREE.Vector3(Math.cos(ra) * rr, 0.2 + i * 0.05, Math.sin(ra) * rr),
        restRot: new THREE.Euler((rand() - 0.5) * 0.4, rand() * Math.PI * 2, (rand() - 0.5) * 0.4),
        from,
        phase: rand() * Math.PI * 2,
        phase2: rand() * Math.PI * 2,
        freq: 9 + rand() * 5,
        freq2: 7 + rand() * 6,
        hop: 0.45 + rand() * 0.55,
        spin: new THREE.Vector3(2 + rand() * 4, 1 + rand() * 3, 2 + rand() * 4),
        apex: new THREE.Vector3(Math.cos(sa) * 1.0, 3.1 + rand() * 0.9, Math.sin(sa) * 1.0),
        seat,
        dealDelay: 0,
        finalYaw: -sa + Math.PI / 2,
      });
    }
    chits
      .slice()
      .sort((a, b) => a.seat - b.seat)
      .forEach((c, rank) => (c.dealDelay = rank * (0.36 / Math.max(1, n - 1))));
    const myChit = chits.find((c) => c.seat === myIndex);

    // ---------------- Gold dust ----------------
    const dustCount = 160;
    const dustPos = new Float32Array(dustCount * 3);
    const dustSeed = Array.from({ length: dustCount }, () => [rand() * Math.PI * 2, 0.6 + rand() * 2.2, rand() * 2.5, 0.3 + rand()]);
    const dustGeo = track(new THREE.BufferGeometry());
    dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    const dustMat = track(
      new THREE.PointsMaterial({
        color: 0xffd56b,
        size: 0.11,
        map: track(makeMoteTexture()),
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const dust = new THREE.Points(dustGeo, dustMat);
    scene.add(dust);

    // ---------------- Pose functions ----------------
    const secs = durationMs / 1000;
    const shakeAmp = (u: number) => smooth(0, 0.12, u) * (1 - 0.25 * smooth(0.9, 1, u)) * motion;

    const tmpV = new THREE.Vector3();
    const tmpQ = new THREE.Quaternion();
    const tmpE = new THREE.Euler();

    const poseBowl = (p: number) => {
      bowl.position.set(0, 0, 0);
      bowl.rotation.set(0, 0, 0);
      if (p >= GATHER_END && p < SHAKE_END) {
        const u = seg(p, GATHER_END, SHAKE_END);
        const t = (p - GATHER_END) * secs;
        const A = shakeAmp(u);
        bowl.position.set(Math.sin(t * 13) * 0.14 * A, 0.18 * A + Math.abs(Math.sin(t * 11)) * 0.14 * A, Math.cos(t * 9) * 0.1 * A);
        bowl.rotation.set(Math.sin(t * 12) * 0.2 * A, t * 0.9 * A, Math.cos(t * 10.5) * 0.2 * A);
      } else if (p >= SHAKE_END && p < DEAL_END) {
        const u = seg(p, SHAKE_END, DEAL_END);
        const lift = Math.sin(Math.min(1, u * 2.2) * Math.PI) * 0.55 * motion;
        bowl.position.set(0, 0.15 + lift, 0);
        bowl.rotation.set(-Math.sin(Math.min(1, u * 2.5) * Math.PI) * 0.55 * motion, 0, 0);
      }
    };

    // Chit pose while it is inside the bowl (gather end -> shake end), written into tmpV / tmpE (world)
    const insideBowlPose = (c: ChitRig, p: number) => {
      const u = seg(p, GATHER_END, SHAKE_END);
      const t = (p - GATHER_END) * secs;
      const A = shakeAmp(u);
      tmpV.set(
        c.rest.x + Math.sin(t * c.freq + c.phase) * 0.16 * A,
        c.rest.y + Math.abs(Math.sin(t * c.freq2 + c.phase2)) * c.hop * A,
        c.rest.z + Math.cos(t * c.freq + c.phase2) * 0.16 * A
      );
      bowl.localToWorld(tmpV);
      tmpE.set(
        c.restRot.x + t * c.spin.x * A,
        c.restRot.y + t * c.spin.y * A,
        c.restRot.z + t * c.spin.z * A
      );
    };

    const tossStart = chits.map(() => new THREE.Vector3());
    const tossStartRot = chits.map(() => new THREE.Euler());
    // Pre-compute where every chit leaves the bowl so the toss is continuous
    poseBowl(SHAKE_END - 1e-4);
    bowl.updateMatrixWorld(true);
    chits.forEach((c, i) => {
      insideBowlPose(c, SHAKE_END - 1e-4);
      tossStart[i].copy(tmpV);
      tossStartRot[i].copy(tmpE);
    });

    const ctrl = new THREE.Vector3();
    const poseChit = (c: ChitRig, i: number, p: number) => {
      const m = c.mesh;
      if (p < GATHER_END) {
        const u = easeInOutCubic(seg(p, 0, GATHER_END));
        tmpV.copy(c.rest);
        ctrl.copy(c.from).lerp(tmpV, 0.5);
        ctrl.y = Math.max(c.from.y, tmpV.y) + 1.6;
        bezier(m.position, c.from, ctrl, tmpV, u);
        m.rotation.set(c.restRot.x + (1 - u) * 6, c.restRot.y + (1 - u) * 4, c.restRot.z);
        return;
      }
      if (p < SHAKE_END) {
        insideBowlPose(c, p);
        m.position.copy(tmpV);
        m.rotation.copy(tmpE);
        return;
      }
      if (p < TOSS_END) {
        const u = seg(p, SHAKE_END, TOSS_END);
        const e = easeOutCubic(u);
        m.position.copy(tossStart[i]).lerp(c.apex, e);
        m.position.y += Math.sin(u * Math.PI) * 0.4;
        const s = u * 9;
        m.rotation.set(tossStartRot[i].x + s * c.spin.x * 0.4, tossStartRot[i].y + s, tossStartRot[i].z + s * c.spin.z * 0.4);
        return;
      }
      // Deal: fly from the apex to the seat, then settle flat
      const uAll = seg(p, TOSS_END, DEAL_END);
      const u = clamp01((uAll - c.dealDelay) / 0.64);
      const target = landing[c.seat];
      ctrl.copy(c.apex).lerp(target, 0.5);
      ctrl.y = c.apex.y + 0.9;
      const e = easeInOutCubic(u);
      bezier(m.position, c.apex, ctrl, target, e);
      if (u > 0.82) m.position.y += Math.sin(((u - 0.82) / 0.18) * Math.PI) * 0.12; // little bounce
      const hover = (1 - u) * (p - TOSS_END) * secs;
      const k = easeOutBack(u);
      const spinX = tossStartRot[i].x + 9 * c.spin.x * 0.4 + hover * 6;
      const spinY = tossStartRot[i].y + 9 + hover * 3;
      const spinZ = tossStartRot[i].z + 9 * c.spin.z * 0.4 + hover * 5;
      // Ease spin rotation towards a flat resting chit
      tmpQ.setFromEuler(tmpE.set(spinX, spinY, spinZ));
      m.quaternion.copy(tmpQ).slerp(new THREE.Quaternion().setFromEuler(tmpE.set(0, c.finalYaw, 0)), clamp01(k));
    };

    // ---------------- Resize ----------------
    const resize = () => {
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // ---------------- Sound cues ----------------
    let lastPhase = -1;
    let lastTumble = 0;
    const playCue = (p: number, now: number) => {
      const phase = p < GATHER_END ? 0 : p < SHAKE_END ? 1 : p < TOSS_END ? 2 : p < DEAL_END ? 3 : 4;
      if (phase !== lastPhase) {
        // Skip cues for phases that already passed when we joined late
        if (lastPhase !== -1 || phase <= 1) {
          if (phase === 0) sounds.playPaperRustle();
          if (phase === 2) sounds.playPaperRustle();
          if (phase === 4) sounds.playCoinClink();
        }
        lastPhase = phase;
      }
      if (phase === 1 && now - lastTumble > 850) {
        lastTumble = now;
        sounds.playBowlTumble();
      }
    };

    // ---------------- Loop ----------------
    let raf = 0;
    let doneAt: number | null = null;
    let lastProgressUpdate = 0;
    let contextLost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    renderer.domElement.addEventListener("webglcontextlost", onLost);

    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (contextLost) return;
      const now = performance.now();
      const p = clamp01((now - (startRef.current ?? now)) / durationMs);

      poseBowl(p);
      bowl.updateMatrixWorld(true);
      chits.forEach((c, i) => poseChit(c, i, p));

      // Dust & glow follow the shake intensity
      const shakeU = seg(p, GATHER_END, SHAKE_END);
      const burst = p >= SHAKE_END && p < TOSS_END + 0.06 ? Math.sin(seg(p, SHAKE_END, TOSS_END + 0.06) * Math.PI) : 0;
      const intensity = p >= GATHER_END && p < SHAKE_END ? shakeAmp(shakeU) : 0;
      dustMat.opacity = Math.max(intensity * 0.65, burst);
      const tt = now / 1000;
      for (let i = 0; i < dustCount; i++) {
        const [a, r, h, s] = dustSeed[i];
        const ang = a + tt * s * (0.6 + intensity);
        const rr = r + burst * 1.5;
        dustPos[i * 3] = Math.cos(ang) * rr;
        dustPos[i * 3 + 1] = 0.5 + ((h + tt * s * 0.6) % 2.5) + burst * 1.2;
        dustPos[i * 3 + 2] = Math.sin(ang) * rr;
      }
      dustGeo.attributes.position.needsUpdate = true;
      bowlGlow.intensity = 0.4 + intensity * 1.5 + burst * 2;

      // Highlight the player's own chit once it lands
      const landed = clamp01((p - DEAL_END) / (1 - DEAL_END));
      const pulse = 0.5 + 0.5 * Math.sin(tt * 5);
      if (myChit) myChit.mat.emissiveIntensity = landed * (0.25 + 0.35 * pulse);
      (myGlow.material as THREE.MeshBasicMaterial).opacity = landed * (0.35 + 0.4 * pulse);

      renderer.render(scene, camera);
      playCue(p, now);

      if (now - lastProgressUpdate > 100) {
        lastProgressUpdate = now;
        setProgress(p);
      }
      if (p >= 1) {
        if (doneAt === null) doneAt = now;
        else if (now - doneAt > 900 && now - doneAt < 1500) mount.style.opacity = "0";
        else if (now - doneAt >= 1500) {
          doneAt = Infinity;
          onDoneRef.current();
        }
      }
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      mount.style.opacity = "";
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
    // seatKey captures seat changes; other props are fixed for one kulukkal
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglOk, seed, round, durationMs, seatKey, myUserId, mode, courtSize]);

  // The drawing loop ends the shuffle, but it stops in a covered or minimised tab
  // and when the graphics driver resets. The clock closes it on time regardless.
  useEffect(() => {
    const t = window.setTimeout(() => onDoneRef.current(), remainingMs + 1800);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc skips the animation locally
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onDoneRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (!webglOk) {
    return <BrassBowlToss3D isOpen onComplete={onDone} />;
  }

  const hud = typeof document === "undefined" ? null : document.querySelector(".hall");
  return (
    <>
      <div ref={mountRef} className="kul-canvas" aria-hidden="true" />
      {hud &&
        createPortal(
          <div className="kul-hud" role="status" aria-label={`Kulukkal shuffle for round ${round}`}>
            <p>{phaseCaption(progress)}</p>
            <div className="kul-bar" aria-hidden="true">
              <i style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <button type="button" className="hall-btn" onClick={onDone}>
              Skip <SkipForward aria-hidden="true" />
            </button>
          </div>,
          hud
        )}
    </>
  );
}
