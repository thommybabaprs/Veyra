import { useEffect, useRef } from 'react';

interface AcousticShaderProps {
  mode: 'access-off' | 'access-on' | 'access-busy' | 'access-retry' | 'sound';
  energy: number;
  quiet: boolean;
}

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// Pearlescent porcelain & brushed-titanium acoustic silk contour shader
const FRAG = `
precision highp float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform vec3 u_tint;
uniform float u_tintStrength;
uniform float u_energy;

float waveField(vec2 p, float t) {
  float w = 0.0;
  w += sin(p.x * 2.2 + t * 0.42 + cos(p.y * 1.9 - t * 0.3)) * 0.50;
  w += sin(p.x * 4.1 - p.y * 2.6 + t * 0.28) * 0.28;
  w += cos(p.y * 3.4 + p.x * 1.4 - t * 0.24) * 0.22;
  return w;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  vec2 asp = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
  vec2 p = (uv - 0.5) * asp * 1.9;

  vec2 mp = (u_mouse - 0.5) * asp * 1.4;
  float md = length(p - mp);
  p += normalize(p - mp + 0.001) * exp(-md * 2.1) * 0.08;

  float t = u_time;
  float f = waveField(p, t);
  float f2 = waveField(p + vec2(0.45, -0.32), t * 0.8 + 1.4);

  // Soft sculptural satin folds in studio silver-alabaster
  float ridge = smoothstep(-0.85, 0.9, f);
  float sheen = pow(max(0.0, 0.5 + 0.5 * sin((f + f2 * 0.65) * 4.6)), 3.0);

  // Fine topographic acoustic contour lines
  float contourVal = abs(fract((f * 2.1 + f2 * 0.6) * 1.35) - 0.5);
  float contour = smoothstep(0.032, 0.0, contourVal) * 0.055;

  vec3 baseLight = vec3(0.953, 0.957, 0.965);
  vec3 baseShadow = vec3(0.892, 0.900, 0.916);
  vec3 col = mix(baseShadow, baseLight, ridge);

  // Highlight folds + subtle ambient tint
  col = mix(col, vec3(0.992, 0.993, 0.996), sheen * 0.42);
  float tintMask = smoothstep(0.15, 0.95, sheen) * (0.55 + 0.45 * u_energy);
  col = mix(col, u_tint, tintMask * u_tintStrength);

  // Delicate architectural contour hairlines
  vec3 lineCol = mix(vec3(0.55, 0.58, 0.64), u_tint, u_tintStrength * 2.5);
  col = mix(col, lineCol, contour);

  // Subtle corner vignette keeping edges grounded
  float vig = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(1.15, 1.0)));
  col = mix(col * 0.965, col, vig);

  gl_FragColor = vec4(col, 1.0);
}
`;

function getTint(mode: AcousticShaderProps['mode']): { rgb: [number, number, number]; strength: number } {
  switch (mode) {
    case 'access-on':
      return { rgb: [0.06, 0.72, 0.50], strength: 0.22 };
    case 'access-busy':
      return { rgb: [0.95, 0.62, 0.06], strength: 0.20 };
    case 'access-retry':
      return { rgb: [0.96, 0.31, 0.14], strength: 0.23 };
    case 'sound':
      return { rgb: [0.98, 0.34, 0.17], strength: 0.18 };
    default:
      return { rgb: [0.42, 0.47, 0.56], strength: 0.08 };
  }
}

export function AcousticShader({ mode, energy, quiet }: AcousticShaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ mode, energy, quiet, mx: 0.5, my: 0.5, tx: 0.5, ty: 0.5 });

  useEffect(() => {
    stateRef.current.mode = mode;
    stateRef.current.energy = energy;
    stateRef.current.quiet = quiet;
  }, [mode, energy, quiet]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onMove = (e: PointerEvent) => {
      stateRef.current.tx = e.clientX / Math.max(window.innerWidth, 1);
      stateRef.current.ty = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const reducedMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let gl: WebGLRenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    } catch {
      gl = null;
    }

    let raf = 0;
    let time = 1.4;
    let lastTs = performance.now();
    let curTint: [number, number, number] = [...getTint(stateRef.current.mode).rgb];
    let curStrength = getTint(stateRef.current.mode).strength;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      if (gl) gl.viewport(0, 0, w, h);
    };
    resize();
    window.addEventListener('resize', resize);

    if (gl) {
      const compile = (type: number, src: string) => {
        const sh = gl!.createShader(type)!;
        gl!.shaderSource(sh, src);
        gl!.compileShader(sh);
        return sh;
      };
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(prog, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      const uRes = gl.getUniformLocation(prog, 'u_res');
      const uTime = gl.getUniformLocation(prog, 'u_time');
      const uMouse = gl.getUniformLocation(prog, 'u_mouse');
      const uTint = gl.getUniformLocation(prog, 'u_tint');
      const uTintStrength = gl.getUniformLocation(prog, 'u_tintStrength');
      const uEnergy = gl.getUniformLocation(prog, 'u_energy');

      const renderFrame = (now: number) => {
        const dt = Math.min((now - lastTs) / 1000, 0.05);
        lastTs = now;
        const st = stateRef.current;
        const paused = st.quiet || reducedMq.matches || document.hidden;
        if (!paused) {
          const speed = st.mode === 'access-busy' ? 1.55 : st.mode === 'access-on' ? 0.92 : st.mode === 'sound' ? 0.65 + st.energy * 0.6 : 0.45;
          time += dt * speed;
        }
        st.mx += (st.tx - st.mx) * 0.055;
        st.my += (st.ty - st.my) * 0.055;

        const target = getTint(st.mode);
        curTint[0] += (target.rgb[0] - curTint[0]) * 0.04;
        curTint[1] += (target.rgb[1] - curTint[1]) * 0.04;
        curTint[2] += (target.rgb[2] - curTint[2]) * 0.04;
        curStrength += (target.strength - curStrength) * 0.04;

        gl!.uniform2f(uRes, canvas.width, canvas.height);
        gl!.uniform1f(uTime, time);
        gl!.uniform2f(uMouse, st.mx, st.my);
        gl!.uniform3f(uTint, curTint[0], curTint[1], curTint[2]);
        gl!.uniform1f(uTintStrength, curStrength);
        gl!.uniform1f(uEnergy, st.energy);
        gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

        raf = requestAnimationFrame(renderFrame);
      };
      raf = requestAnimationFrame(renderFrame);
    } else {
      // Graceful Canvas2D contour fallback
      const ctx = canvas.getContext('2d');
      const render2d = (now: number) => {
        const dt = Math.min((now - lastTs) / 1000, 0.05);
        lastTs = now;
        const st = stateRef.current;
        if (!(st.quiet || reducedMq.matches || document.hidden)) time += dt * 0.6;
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const target = getTint(st.mode);
          const grad = ctx.createLinearGradient(0, 0, w, h);
          grad.addColorStop(0, '#f4f5f7');
          grad.addColorStop(1, '#e8ebef');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
          const r = Math.round(target.rgb[0] * 255);
          const g = Math.round(target.rgb[1] * 255);
          const b = Math.round(target.rgb[2] * 255);
          ctx.strokeStyle = `rgba(${r},${g},${b},${(target.strength * 0.8).toFixed(3)})`;
          ctx.lineWidth = 1.25;
          for (let i = 0; i < 16; i++) {
            const base = (i / 15) * h;
            ctx.beginPath();
            for (let x = 0; x <= w; x += 28) {
              const y = base + Math.sin(x * 0.004 + time + i * 0.55) * 32 + Math.cos(x * 0.002 - time * 0.6 + i) * 18;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
        raf = requestAnimationFrame(render2d);
      };
      raf = requestAnimationFrame(render2d);
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 h-full w-full pointer-events-none"
      style={{ zIndex: 0 }}
    />
  );
}
