import { useEffect, useRef, useState } from "react";
import { ISLAND_SHAPE, MAP_HEIGHT, MAP_WIDTH } from "./mapData";

/** Fixed oblique projection: z=0 shares the SVG gameplay coordinates exactly. */
export function TerrainFoundation() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [generation, setGeneration] = useState(0);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    if (!gl) return;
    const vertex = gl.createShader(gl.VERTEX_SHADER)!;
    const fragment = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(vertex, `
      attribute vec3 position;
      attribute vec3 color;
      varying vec3 tint;
      void main() {
        vec2 projected = vec2(position.x, position.y - position.z * .8);
        gl_Position = vec4(projected.x / ${MAP_WIDTH.toFixed(1)} * 2. - 1.,
          1. - projected.y / ${MAP_HEIGHT.toFixed(1)} * 2., 0., 1.);
        tint = color;
      }`);
    gl.shaderSource(fragment, `precision mediump float;
      varying vec3 tint;
      void main() { gl_FragColor = vec4(tint, 1.); }`);
    gl.compileShader(vertex);
    gl.compileShader(fragment);
    const program = gl.createProgram()!;
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program); gl.deleteShader(vertex); gl.deleteShader(fragment);
      return;
    }
    // Sample the same smooth coastline as the visible surface, avoiding seams.
    const outline = document.createElementNS("http://www.w3.org/2000/svg", "path");
    outline.setAttribute("d", ISLAND_SHAPE.sandPath);
    const length = outline.getTotalLength();
    const ring = Array.from({ length: 320 }, (_, i) => outline.getPointAtLength(i / 320 * length));
    const data: number[] = [];
    const bands = [0, -12, -40, -76];
    const tones = [[.57, .52, .32], [.39, .34, .24], [.28, .29, .25]];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      // Only camera-facing walls; the ground surface hides the rear faces.
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx >= 0) continue;
      const light = .78 + .25 * (-dx - dy * .5) / Math.hypot(dx, dy);
      for (let band = 0; band < 3; band++) {
        const color = tones[band].map(c => c * light);
        const top = bands[band], bottom = bands[band + 1];
        for (const [p, z] of [[a, top], [b, top], [b, bottom], [a, top], [b, bottom], [a, bottom]] as const) {
          data.push(p.x, p.y, z, ...color);
        }
      }
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.useProgram(program);
    for (const [name, offset] of [["position", 0], ["color", 12]] as const) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
    }
    const render = () => {
      const width = Math.min(MAP_WIDTH, Math.max(1, canvas.getBoundingClientRect().width * devicePixelRatio));
      canvas.width = Math.round(width);
      canvas.height = Math.round(width * MAP_HEIGHT / MAP_WIDTH);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 6);
    };
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    const lost = (event: Event) => { event.preventDefault(); };
    const restored = () => setGeneration(value => value + 1);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    render();
    return () => {
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
      gl.deleteBuffer(buffer); gl.deleteProgram(program);
      gl.deleteShader(vertex); gl.deleteShader(fragment);
    };
  }, [generation]);
  return <g pointerEvents="none" data-terrain="3d-foundation">
    <path d={ISLAND_SHAPE.sandPath} transform="translate(0 66)" fill="#334b45" opacity=".25" />
    {/* Also provides a readable foundation on devices without WebGL. */}
    <path d={ISLAND_SHAPE.sandPath} transform="translate(0 56)" fill="#555347" />
    <path d={ISLAND_SHAPE.sandPath} transform="translate(0 28)" fill="#7b7050" />
    <foreignObject x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
      <canvas ref={ref} aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }} />
    </foreignObject>
  </g>;
}
