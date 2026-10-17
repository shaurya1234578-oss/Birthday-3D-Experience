import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import "./App.css";

const messages = [
  "The universe thinks you should explore a little further.",
  "That was close. The Moon is watching. 🌙",
  "Sakshu, the stars are waiting… ✨",
  "Hmm… are you sure, Sakshu? 👀",
];

function randomFactory(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function makeLunarMaps() {
  const width = 2048;
  const height = 1024;
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = width;
  colorCanvas.height = bumpCanvas.height = height;
  const colorContext = colorCanvas.getContext("2d");
  const bumpContext = bumpCanvas.getContext("2d");
  const random = randomFactory(12010);

  colorContext.fillStyle = "#888a8e";
  colorContext.fillRect(0, 0, width, height);
  bumpContext.fillStyle = "#808080";
  bumpContext.fillRect(0, 0, width, height);

  // Layered, irregular maria and highland variation give the sphere a broad albedo pattern.
  for (let i = 0; i < 95; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const rx = 18 + random() * 130;
    const ry = rx * (0.35 + random() * 0.6);
    const dark = random() > 0.48;
    colorContext.save();
    colorContext.translate(x, y);
    colorContext.rotate(random() * Math.PI);
    colorContext.scale(1, ry / rx);
    const gradient = colorContext.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    gradient.addColorStop(0, dark ? "rgba(43,45,49,.28)" : "rgba(218,217,211,.12)");
    gradient.addColorStop(0.72, dark ? "rgba(59,61,65,.20)" : "rgba(192,191,186,.07)");
    gradient.addColorStop(1, "rgba(80,81,84,0)");
    colorContext.fillStyle = gradient;
    colorContext.beginPath();
    colorContext.arc(0, 0, rx, 0, Math.PI * 2);
    colorContext.fill();
    colorContext.restore();
  }

  // Thousands of varied impact craters are baked into the maps, not rendered as separate objects.
  for (let i = 0; i < 2300; i += 1) {
    const x = random() * width;
    const y = 8 + random() * (height - 16);
    const radius = 1.5 + Math.pow(random(), 2.6) * 28;
    const strength = 0.10 + random() * 0.34;
    const crater = colorContext.createRadialGradient(
      x - radius * 0.20,
      y - radius * 0.24,
      radius * 0.12,
      x,
      y,
      radius,
    );
    crater.addColorStop(0, `rgba(38,40,44,${strength * 0.42})`);
    crater.addColorStop(0.58, `rgba(65,67,71,${strength * 0.28})`);
    crater.addColorStop(0.79, `rgba(222,220,214,${strength * 0.22})`);
    crater.addColorStop(0.92, `rgba(51,53,57,${strength * 0.24})`);
    crater.addColorStop(1, "rgba(90,91,94,0)");
    colorContext.fillStyle = crater;
    colorContext.beginPath();
    colorContext.arc(x, y, radius, 0, Math.PI * 2);
    colorContext.fill();

    const relief = bumpContext.createRadialGradient(x - radius * 0.16, y - radius * 0.17, radius * 0.08, x, y, radius);
    relief.addColorStop(0, `rgba(75,75,75,${strength * 0.7})`);
    relief.addColorStop(0.62, `rgba(104,104,104,${strength * 0.32})`);
    relief.addColorStop(0.8, `rgba(186,186,186,${strength * 0.42})`);
    relief.addColorStop(0.94, `rgba(111,111,111,${strength * 0.25})`);
    relief.addColorStop(1, "rgba(128,128,128,0)");
    bumpContext.fillStyle = relief;
    bumpContext.beginPath();
    bumpContext.arc(x, y, radius, 0, Math.PI * 2);
    bumpContext.fill();
  }

  // Fine grain keeps the surface from reading as smooth or synthetic.
  const pixels = colorContext.getImageData(0, 0, width, height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grain = (random() - 0.5) * 15;
    pixels.data[i] += grain;
    pixels.data[i + 1] += grain;
    pixels.data[i + 2] += grain;
  }
  colorContext.putImageData(pixels, 0, 0);

  const color = new THREE.CanvasTexture(colorCanvas);
  color.colorSpace = THREE.SRGBColorSpace;
  color.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.anisotropy = 8;
  return { color, bump };
}

function SpaceCanvas({ phase, reducedMotion }) {
  const canvasRef = useRef(null);
  const phaseRef = useRef(phase);
  const motionRef = useRef(reducedMotion);

  useEffect(() => {
    phaseRef.current = phase;
    motionRef.current = reducedMotion;
  }, [phase, reducedMotion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
    } catch {
      canvas.dataset.webglUnavailable = "true";
      return undefined;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 120);
    camera.position.set(0, 0, 10);
    const moonGroup = new THREE.Group();
    moonGroup.position.set(0, 1.0, 0);
    scene.add(moonGroup);

    const maps = makeLunarMaps();
    const moonMaterial = new THREE.MeshStandardMaterial({
      map: maps.color,
      bumpMap: maps.bump,
      bumpScale: 0.025,
      roughness: 0.98,
      metalness: 0,
    });
    const moon = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), moonMaterial);
    moon.rotation.set(0.08, -0.4, 0.12);
    moonGroup.add(moon);

    const sunlight = new THREE.DirectionalLight(0xfff7ec, 3.1);
    sunlight.position.set(-3.3, 2.4, 4.2);
    scene.add(sunlight);
    const fill = new THREE.DirectionalLight(0x9daeff, 0.32);
    fill.position.set(3, -1, -2);
    scene.add(fill);
    scene.add(new THREE.AmbientLight(0x75809b, 0.13));

    const starRandom = randomFactory(641210);
    const starCount = 2200;
    const positions = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const colors = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const i3 = i * 3;
      positions[i3] = (starRandom() - 0.5) * 33;
      positions[i3 + 1] = (starRandom() - 0.5) * 19;
      positions[i3 + 2] = -2 - starRandom() * 34;
      const prominent = starRandom();
      sizes[i] = prominent > 0.994 ? 3.8 + starRandom() * 2.2 : prominent > 0.93 ? 1.6 + starRandom() * 1.4 : 0.45 + starRandom() * 0.95;
      phases[i] = starRandom() * Math.PI * 2;
      const tint = starRandom();
      const color = tint > 0.985 ? new THREE.Color(0xc6b9ff) : tint > 0.94 ? new THREE.Color(0xbcdcff) : new THREE.Color(0xf4f5ff);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    starGeometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    starGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const starMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
      vertexShader: `attribute float aSize; attribute float aPhase; uniform float uTime; uniform float uPixelRatio; varying float vAlpha; varying vec3 vColor; void main(){ vec4 mvPosition=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mvPosition; float pulse=0.78+0.22*sin(uTime*0.55+aPhase); gl_PointSize=clamp(aSize*uPixelRatio*pulse*(22.0/-mvPosition.z),1.0,16.0); vAlpha=0.56+0.44*pulse; vColor=color; }`,
      fragmentShader: `varying float vAlpha; varying vec3 vColor; void main(){ vec2 p=gl_PointCoord-0.5; float d=length(p); float core=1.0-smoothstep(0.02,0.5,d); float halo=1.0-smoothstep(0.05,0.5,d); gl_FragColor=vec4(vColor,core*vAlpha*0.82+halo*0.10); }`,
    });
    const starPoints = new THREE.Points(starGeometry, starMaterial);
    scene.add(starPoints);

    const arcPoints = [];
    for (let i = 0; i <= 180; i += 1) {
      const angle = (Math.PI * i) / 180;
      arcPoints.push(new THREE.Vector3(Math.cos(angle) * 18, 5.5 + Math.sin(angle) * 0.72, -16));
    }
    const arcGeometry = new THREE.BufferGeometry().setFromPoints(arcPoints);
    const arc = new THREE.Line(arcGeometry, new THREE.LineBasicMaterial({ color: 0xe59c63, transparent: true, opacity: 0.18 }));
    scene.add(arc);

    const glowTextureCanvas = document.createElement("canvas");
    glowTextureCanvas.width = glowTextureCanvas.height = 128;
    const glowContext = glowTextureCanvas.getContext("2d");
    const glow = glowContext.createRadialGradient(64, 64, 1, 64, 64, 64);
    glow.addColorStop(0, "rgba(237,245,255,0.9)");
    glow.addColorStop(0.12, "rgba(185,209,255,0.5)");
    glow.addColorStop(0.42, "rgba(143,167,255,0.1)");
    glow.addColorStop(1, "rgba(143,167,255,0)");
    glowContext.fillStyle = glow;
    glowContext.fillRect(0, 0, 128, 128);
    const centralGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowTextureCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.76 }));
    centralGlow.position.set(-2.2, 1.55, -8);
    centralGlow.scale.set(1.35, 1.35, 1);
    scene.add(centralGlow);

    const pointer = new THREE.Vector2();
    const onPointerMove = (event) => {
      pointer.x = (event.clientX / window.innerWidth - 0.5) * 2;
      pointer.y = (event.clientY / window.innerHeight - 0.5) * 2;
    };
    const onResize = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7));
      starMaterial.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("resize", onResize);

    const timer = new THREE.Timer();
    timer.connect(document);
    let frame = 0;
    let disposed = false;
    let zoomStartedAt = null;
    let previousPhase = "moon";
    const render = () => {
      if (disposed) return;
      frame = window.requestAnimationFrame(render);
      timer.update();
      const elapsed = timer.getElapsed();
      const motionAllowed = !motionRef.current;
      const currentPhase = phaseRef.current;
      if (currentPhase !== previousPhase && currentPhase === "zooming") zoomStartedAt = elapsed;
      previousPhase = currentPhase;
      const introT = motionAllowed ? Math.min(elapsed / 2.4, 1) : 1;
      const easedIntro = 1 - Math.pow(1 - introT, 4);
      moonGroup.scale.setScalar(0.025 + easedIntro * 0.975);
      camera.position.z = 10 - easedIntro * 1.7;
      if (currentPhase === "zooming") {
        const zoomT = Math.min(Math.max((elapsed - (zoomStartedAt ?? elapsed)) / 1.8, 0), 1);
        const easedZoom = zoomT * zoomT * (3 - 2 * zoomT);
        moonGroup.scale.setScalar(motionAllowed ? 1 + easedZoom * 6.8 : 1);
      }
      if (motionAllowed && currentPhase === "moon") {
        moon.rotation.y += 0.00018;
        moonGroup.position.x += (pointer.x * 0.075 - moonGroup.position.x) * 0.012;
        moonGroup.position.y += (1.0 - pointer.y * 0.14 - moonGroup.position.y) * 0.012;
        starPoints.rotation.y += 0.000025;
      }
      starMaterial.uniforms.uTime.value = motionAllowed ? elapsed : 0;
      if (currentPhase === "zooming") {
        const zoomT = Math.min(Math.max((elapsed - (zoomStartedAt ?? elapsed)) / 1.8, 0), 1);
        starPoints.material.opacity = 1 - zoomT;
        arc.material.opacity = 0.18 * (1 - zoomT);
      }
      renderer.render(scene, camera);
    };
    render();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", onResize);
      starGeometry.dispose();
      starMaterial.dispose();
      arcGeometry.dispose();
      arc.material.dispose();
      moon.geometry.dispose();
      moonMaterial.dispose();
      maps.color.dispose();
      maps.bump.dispose();
      renderer.dispose();
      timer.dispose();
    };
  }, []);

  return <canvas ref={canvasRef} className="space-canvas" aria-hidden="true" />;
}

export default function App() {
  const [phase, setPhase] = useState("moon");
  const [noPosition, setNoPosition] = useState({ x: 88, y: 0 });
  const [noAttempts, setNoAttempts] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const sceneRef = useRef(null);
  const dodgeRef = useRef(null);
  const transitionTimerRef = useRef(null);
  const messageIndex = Math.max(0, noAttempts - 1) % messages.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener?.("change", update);
    return () => query.removeEventListener?.("change", update);
  }, []);

  useEffect(() => () => window.clearTimeout(transitionTimerRef.current), []);

  function dodgeNo(event) {
    if (phase !== "moon") return;
    event?.preventDefault();
    const bounds = sceneRef.current?.querySelector(".actions")?.getBoundingClientRect();
    if (!bounds) return;
    const buttonWidth = Math.min(112, bounds.width * 0.32);
    const buttonHeight = 50;
    const halfWidth = (buttonWidth / 2 / bounds.width) * 100;
    const goRight = noAttempts % 2 === 0;
    const x = goRight
      ? Math.min(94 - halfWidth, 80 + Math.random() * 10)
      : Math.max(6 + halfWidth, 20 - Math.random() * 10);
    const y = Math.min(bounds.height - buttonHeight - 24, Math.max(6, 24 + (Math.random() - 0.5) * 20));
    setNoPosition({ x, y });
    setNoAttempts((count) => count + 1);
  }

  function beginJourney() {
    if (phase !== "moon") return;
    setPhase("zooming");
    transitionTimerRef.current = window.setTimeout(() => setPhase("white"), reducedMotion ? 100 : 2200);
  }

  const isWhite = phase === "white";
  return (
    <main className={`universe ${phase === "zooming" ? "is-zooming" : ""} ${isWhite ? "is-white" : ""} ${reducedMotion ? "reduced-motion" : ""}`} ref={sceneRef}>
      {!isWhite && <SpaceCanvas phase={phase} reducedMotion={reducedMotion} />}
      {isWhite ? null : (
        <section className={`invitation ${phase === "zooming" ? "is-fading" : ""}`} aria-labelledby="invite-title">
          <div className="topline"><span className="topline-star">✳</span> A LITTLE UNIVERSE, MADE FOR SAKSHU</div>
          <div className="moon-caption"><span className="caption-line" /> DECEMBER 10 <span className="caption-dot">·</span> SOMEWHERE BEYOND THE BLUE <span className="caption-line" /></div>
          <h1 id="invite-title">Do you want to go<br /><em>further into your own space?</em></h1>
          <p className="supporting-copy" aria-live="polite">{noAttempts === 0 ? "I saved you a place among the stars." : messages[messageIndex]}</p>
          <div className="actions">
            <button className="yes-button" type="button" onClick={beginJourney} disabled={phase !== "moon"}>
              Yes, let’s go <span aria-hidden="true">↗</span>
            </button>
            <button
              ref={dodgeRef}
              className={`no-button ${noAttempts ? "has-moved" : ""}`}
              type="button"
              style={{ left: `${noPosition.x}%`, top: `${noPosition.y}px` }}
              onPointerEnter={(event) => { if (event.pointerType === "mouse") dodgeNo(event); }}
              onPointerDown={(event) => { if (event.pointerType !== "mouse") dodgeNo(event); }}
              onClick={(event) => { if (event.detail === 0) dodgeNo(event); }}
              disabled={phase !== "moon"}
            >
              No <span aria-hidden="true">🙃</span>
            </button>
          </div>
          <p className="microcopy">A small trip through the things you love.</p>
        </section>
      )}
      {phase === "zooming" && <div className="white-wash" aria-hidden="true" />}
      {reducedMotion && phase === "moon" && <span className="sr-only">Reduced motion is enabled.</span>}
    </main>
  );
}
