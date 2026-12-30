// Draws every square with homes as a flat tile, straight on the graphics card.
import { fromGrid } from "./grid.js";
import { LAYERS, rgb } from "./base.js";

// Each color starts past this many miles.
export const STARTS = [0, 1, 2, 3, 5, 7, 10, 15];
export const NEAR = LAYERS[0];    // squares inside the chosen distance go back to teal, the lowest color

const mercator = ([lon, lat]) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];

const VERTEX = `#version 300 es
in vec2 corner; in vec2 origin; in vec4 sides; in float miles;
uniform mat4 matrix; uniform float limit; uniform float gap; uniform float starts[8]; uniform vec3 layers[8]; uniform vec3 near; out vec3 color;
void main() {
  vec2 at = origin + corner.x * gap * sides.xy + corner.y * gap * sides.zw;
  gl_Position = matrix * vec4(at, 0.0, 1.0);
  int layer = 0;
  for (int i = 1; i < 8; i++) if (miles > starts[i]) layer = i;
  color = miles > limit ? layers[layer] : near;
}`;
const FRAGMENT = `#version 300 es
precision mediump float; in vec3 color; out vec4 result; void main() { result = vec4(color, 1.0); }`;

export class Squares {
  id = "squares"; type = "custom"; limit = 5;

  constructor(grid) {
    const { left, top, cells } = grid.info, corner = (r, c) => mercator(fromGrid(left + c * 1000, top - r * 1000));
    // Positions are stored from a point nearby, because the graphics card keeps only about seven digits.
    const anchor = this.anchor = mercator([-79.5, 35.4]), out = this.data = new Float32Array(cells * 7);
    for (let i = 0, n = 0; i < cells; i++) {
      const r = grid.row[i], c = grid.col[i], a = corner(r, c), b = corner(r, c + 1), d = corner(r + 1, c);
      out.set([a[0] - anchor[0], a[1] - anchor[1], b[0] - a[0], b[1] - a[1], d[0] - a[0], d[1] - a[1], grid.tenths[i] / 10], n);
      n += 7;
    }
    this.count = cells;
  }

  onAdd(map, gl) {
    this.map = map;
    const program = this.program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    this.at = Object.fromEntries(["matrix", "limit", "gap", "starts", "layers", "near"].map((name) => [name, gl.getUniformLocation(program, name)]));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const attribute = (name, size, stride, offset, each) => {
      const at = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(at, each);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), gl.STATIC_DRAW);
    attribute("corner", 2, 2, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.STATIC_DRAW);
    attribute("origin", 2, 7, 0, 1); attribute("sides", 4, 7, 2, 1); attribute("miles", 1, 7, 6, 1);
    gl.bindVertexArray(null);
  }

  update(limit) { this.limit = limit; this.map?.triggerRepaint(); }

  render(gl, args) {
    const m = Float64Array.from(args.defaultProjectionData.mainMatrix), [x, y] = this.anchor;
    for (let i = 0; i < 4; i++) m[12 + i] += m[i] * x + m[4 + i] * y;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.at.matrix, false, new Float32Array(m));
    gl.uniform1f(this.at.limit, this.limit);
    gl.uniform1f(this.at.gap, this.map.getZoom() > 9 ? 0.94 : 1);    // thin gaps once squares are big enough to see
    gl.uniform1fv(this.at.starts, STARTS);
    gl.uniform3fv(this.at.layers, LAYERS.flatMap((hex) => rgb(hex).map((v) => v / 255)));
    gl.uniform3fv(this.at.near, rgb(NEAR).map((v) => v / 255));
    gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.count);
    gl.bindVertexArray(null);
  }
}
