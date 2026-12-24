// Aquí se ejecuta la IA, en un hilo aparte para no bloquear la página.
import { ORT, MODELOS } from "./config.js";

const avisa = (fase, valor, extra) => postMessage({ tipo: "avance", fase, valor, extra });
const motores = {};
const sesiones = {};

async function motor(tipo) {
  if (!motores[tipo]) {
    const ort = await import(ORT + (tipo === "gpu" ? "ort.webgpu.min.mjs" : "ort.wasm.min.mjs"));
    ort.env.wasm.wasmPaths = ORT;
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, Math.ceil((navigator.hardwareConcurrency || 2) / 2))) : 1;
    ort.env.logLevel = "error";
    motores[tipo] = ort;
  }
  return motores[tipo];
}

// Si la misma herramienta se pide dos veces (al elegir la foto y al pulsar el botón), solo se carga una.
const enCurso = {};
function descarga(nombre) {
  return (enCurso[nombre] ||= descargaYa(nombre).finally(() => delete enCurso[nombre]));
}

async function descargaYa(nombre) {
  const m = MODELOS[nombre];
  let cache = null;
  try { cache = await caches.open("cuarto-oscuro-modelos-v1"); } catch {}
  const guardado = cache && (await cache.match(m.url));
  if (guardado) return new Uint8Array(await guardado.arrayBuffer());

  avisa("descarga", 0, m.bytes);
  const r = await fetch(m.url);
  if (!r.ok) throw new Error("descarga");
  const datos = new Uint8Array(m.bytes);
  const lector = r.body.getReader();
  let n = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    if (n + value.length > m.bytes) throw new Error("descarga");
    datos.set(value, n);
    n += value.length;
    avisa("descarga", n / m.bytes, m.bytes);
  }
  if (n !== m.bytes) throw new Error("descarga");
  if (self.crypto?.subtle) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", datos));
    if ([...h].map((b) => b.toString(16).padStart(2, "0")).join("") !== m.sha) throw new Error("descarga");
  }
  try { await cache?.put(m.url, new Response(datos)); } catch {}
  return datos;
}

function sesion(nombre, tipo = "cpu") {
  const clave = nombre + tipo;
  return (sesiones[clave] ||= creaSesion(nombre, tipo).catch((e) => { delete sesiones[clave]; throw e; }));
}

async function creaSesion(nombre, tipo) {
  const datos = await descarga(nombre);
  avisa("prepara", 0);
  const ort = await motor(tipo);
  return ort.InferenceSession.create(datos, {
    executionProviders: [tipo === "gpu" ? "webgpu" : "wasm"],
    logSeverityLevel: 3,
  });
}

// Devuelve la silueta del protagonista (1024 × 1024, de 0 a 255).
async function fondo({ px }) {
  const s = await sesion("fondo");
  const { Tensor } = await motor("cpu");
  avisa("trabaja", 0);
  const L = 1024 * 1024;
  const x = new Float32Array(3 * L);
  for (let i = 0; i < L; i++) for (let c = 0; c < 3; c++) x[c * L + i] = px[i * 4 + c] / 255 - 0.5;
  const y = (await s.run({ input_image: new Tensor("float32", x, [1, 3, 1024, 1024]) })).output_image.data;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < L; i++) { if (y[i] < min) min = y[i]; if (y[i] > max) max = y[i]; }
  const a = new Uint8ClampedArray(L);
  // Si el modelo no ve ningún protagonista, max es casi 0: no se fuerza un recorte.
  if (max > 0.3) for (let i = 0; i < L; i++) a[i] = ((y[i] - min) / (max - min)) * 255;
  return { alfa: a, vacio: max <= 0.3 };
}

// Rellena los huecos de cada recorte de 512 × 512. En la máscara: 255 conserva, 0 rellena.
async function borrar({ zonas, calidad }) {
  const s = await sesion(calidad ? "borrarCalidad" : "borrar");
  const { Tensor } = await motor("cpu");
  const L = 512 * 512;
  const salidas = [];
  for (let z = 0; z < zonas.length; z++) {
    avisa("trabaja", z / zonas.length);
    const { px, mascara } = zonas[z];
    const x = calidad ? new Float32Array(3 * L) : new Uint8Array(3 * L);
    for (let i = 0; i < L; i++) for (let c = 0; c < 3; c++) x[c * L + i] = px[i * 4 + c] / (calidad ? 255 : 1);
    const y = calidad ? (await s.run({
      [s.inputNames[0]]: new Tensor("float32", x, [1, 3, 512, 512]),
      [s.inputNames[1]]: new Tensor("float32", Float32Array.from(mascara, (v) => (v ? 0 : 1)), [1, 1, 512, 512]),
    }))[s.outputNames[0]].data : (await s.run({
      image: new Tensor("uint8", x, [1, 3, 512, 512]),
      mask: new Tensor("uint8", mascara, [1, 1, 512, 512]),
    })).result.data;
    const o = new Uint8ClampedArray(4 * L);
    for (let i = 0; i < L; i++) { for (let c = 0; c < 3; c++) o[i * 4 + c] = y[c * L + i]; o[i * 4 + 3] = 255; }
    salidas.push(o);
  }
  return { salidas };
}

const T = 160, BORDE = 12, NUCLEO = T - 2 * BORDE;

async function sesionAumentar(prueba) {
  if (sesiones.elegidaAumentar) return sesiones.elegidaAumentar;
  const cpu = { s: null, ort: null };
  let elegida = null;
  try {
    const tarjeta = await navigator.gpu?.requestAdapter();
    // Sin tarjeta gráfica de verdad, algunos navegadores la simulan y va mucho más lento.
    if (tarjeta && !tarjeta.info?.isFallbackAdapter && !tarjeta.isFallbackAdapter) {
      const s = await sesion("aumentar", "gpu");
      const ort = await motor("gpu");
      // Algunas tarjetas gráficas dan resultados erróneos sin avisar: se compara un trozo con el procesador.
      const ref = await ort.InferenceSession.create(await descarga("aumentar"), { executionProviders: ["wasm"] });
      const t = () => ({ input: new ort.Tensor("float32", prueba.slice(), [1, 3, T, T]) });
      const a = (await s.run(t())).output.data;
      const b = (await ref.run(t())).output.data;
      let d = 0;
      for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
      await ref.release();
      if (d / a.length < 0.01) elegida = { s, ort, tipo: "gpu" };
    }
  } catch {}
  if (!elegida) {
    cpu.s = await sesion("aumentar");
    cpu.ort = await motor("cpu");
    elegida = { ...cpu, tipo: "cpu" };
  }
  return (sesiones.elegidaAumentar = elegida);
}

// Aumenta la foto por trozos. El modelo siempre da 4x; para 2x y 1x se promedia cada bloque.
async function aumentar({ px, ancho: W, alto: H, escala }) {
  const nx = Math.ceil(W / NUCLEO), ny = Math.ceil(H / NUCLEO);
  const lee = (tx, ty) => {
    const x = new Float32Array(3 * T * T);
    for (let j = 0; j < T; j++) {
      const y0 = Math.min(H - 1, Math.max(0, ty * NUCLEO - BORDE + j));
      for (let i = 0; i < T; i++) {
        const x0 = Math.min(W - 1, Math.max(0, tx * NUCLEO - BORDE + i));
        const p = (y0 * W + x0) * 4, q = j * T + i;
        x[q] = px[p] / 255; x[q + T * T] = px[p + 1] / 255; x[q + 2 * T * T] = px[p + 2] / 255;
      }
    }
    return x;
  };
  const { s, ort, tipo } = await sesionAumentar(lee(nx >> 1, ny >> 1));
  const out = new Uint8ClampedArray(W * H * escala * escala * 4);
  const f = 4 / escala, OT = T * 4, P = OT * OT, AW = W * escala;
  avisa("trabaja", 0, tipo);
  let hechos = 0;
  for (let ty = 0; ty < ny; ty++) for (let tx = 0; tx < nx; tx++) {
    const y = (await s.run({ input: new ort.Tensor("float32", lee(tx, ty), [1, 3, T, T]) })).output.data;
    const w = Math.min(NUCLEO, W - tx * NUCLEO) * escala, h = Math.min(NUCLEO, H - ty * NUCLEO) * escala;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const d = ((ty * NUCLEO * escala + j) * AW + tx * NUCLEO * escala + i) * 4;
      const o = (BORDE * 4 + j * f) * OT + BORDE * 4 + i * f;
      for (let c = 0; c < 3; c++) {
        const k = c * P + o;
        let v = 0;
        for (let b = 0; b < f; b++) for (let a = 0; a < f; a++) v += y[k + b * OT + a];
        v /= f * f;
        out[d + c] = v * 255;
      }
      out[d + 3] = 255;
    }
    avisa("trabaja", ++hechos / (nx * ny), tipo);
  }
  return { px: out };
}

// ---------- Color ----------
const aLineal = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const aSrgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const luz = (y) => (y > 0.008856 ? 116 * Math.cbrt(y) - 16 : 903.3 * y);
const inversa = (t) => (t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787);

// Pone color a una foto: el modelo propone los tonos y el detalle sale de la original.
async function colorear({ px, mini, ancho: W, alto: H }) {
  const s = await sesion("colorear");
  const { Tensor } = await motor("cpu");
  avisa("trabaja", 0);
  const N = 512, L = N * N, x = new Float32Array(3 * L);
  for (let i = 0; i < L; i++) {
    const y = 0.2126 * aLineal[mini[i * 4]] + 0.7152 * aLineal[mini[i * 4 + 1]] + 0.0722 * aLineal[mini[i * 4 + 2]];
    x[i] = x[i + L] = x[i + 2 * L] = aSrgb(y) / 255;
  }
  const ab = (await s.run({ [s.inputNames[0]]: new Tensor("float32", x, [1, 3, N, N]) }))[s.outputNames[0]].data;
  for (let j = 0; j < H; j++) {
    const v = Math.min(N - 1.001, Math.max(0, ((j + 0.5) / H) * N - 0.5)), v0 = v | 0, fv = v - v0;
    for (let i = 0; i < W; i++) {
      const u = Math.min(N - 1.001, Math.max(0, ((i + 0.5) / W) * N - 0.5)), u0 = u | 0, fu = u - u0;
      const q = v0 * N + u0;
      const lee = (c) => (ab[c + q] * (1 - fu) + ab[c + q + 1] * fu) * (1 - fv) + (ab[c + q + N] * (1 - fu) + ab[c + q + N + 1] * fu) * fv;
      const p = (j * W + i) * 4;
      const l = luz(0.2126 * aLineal[px[p]] + 0.7152 * aLineal[px[p + 1]] + 0.0722 * aLineal[px[p + 2]]);
      const fy = (l + 16) / 116, X = 0.95047 * inversa(fy + lee(0) / 500), Y = inversa(fy), Z = 1.08883 * inversa(fy - lee(L) / 200);
      px[p] = aSrgb(3.2406 * X - 1.5372 * Y - 0.4986 * Z);
      px[p + 1] = aSrgb(-0.9689 * X + 1.8758 * Y + 0.0415 * Z);
      px[p + 2] = aSrgb(0.0557 * X - 0.204 * Y + 1.057 * Z);
    }
  }
  return { px };
}

// ---------- Estilos ----------
async function anime({ px, ancho: W, alto: H }) {
  const s = await sesion("anime");
  const { Tensor } = await motor("cpu");
  avisa("trabaja", 0);
  const L = W * H, x = new Float32Array(3 * L);
  for (let i = 0; i < L; i++) for (let c = 0; c < 3; c++) x[c * L + i] = px[i * 4 + c] / 127.5 - 1;
  const y = (await s.run({ [s.inputNames[0]]: new Tensor("float32", x, [1, 3, H, W]) }))[s.outputNames[0]].data;
  for (let i = 0; i < L; i++) for (let c = 0; c < 3; c++) px[i * 4 + c] = (y[c * L + i] + 1) * 127.5;
  return { px };
}

// Desenfoque rápido: tres medias seguidas en cada dirección.
function difumina(o, W, H, r) {
  let a = Float32Array.from(o);
  for (let n = 0; n < 3; n++) for (const [largo, otros, paso, salto] of [[W, H, 1, W], [H, W, W, 1]]) {
    const b = new Float32Array(a.length);
    for (let l = 0; l < otros; l++) {
      const z = l * salto, lee = (i) => a[z + Math.min(largo - 1, Math.max(0, i)) * paso];
      let t = 0;
      for (let k = -r; k <= r; k++) t += lee(k);
      for (let i = 0; i < largo; i++) { b[z + i * paso] = t / (2 * r + 1); t += lee(i + r + 1) - lee(i - r); }
    }
    a = b;
  }
  return a;
}

const grises = (px, L) => { const g = new Float32Array(L); for (let i = 0; i < L; i++) g[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; return g; };

// Filtro de Kuwahara: cada punto toma la media del cuadrante vecino más uniforme, como una pincelada.
function pinta(px, W, H, r) {
  const A = W + 1, sumas = [0, 1, 2, 3].map(() => new Float64Array(A * (H + 1)));
  const cuadrado = new Float64Array(A * (H + 1));
  for (let j = 0; j < H; j++) {
    const f = [0, 0, 0, 0];
    let q = 0;
    for (let i = 0; i < W; i++) {
      const p = (j * W + i) * 4, g = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2], d = (j + 1) * A + i + 1;
      for (let c = 0; c < 3; c++) { f[c] += px[p + c]; sumas[c][d] = sumas[c][d - A] + f[c]; }
      f[3] += g; sumas[3][d] = sumas[3][d - A] + f[3];
      q += g * g; cuadrado[d] = cuadrado[d - A] + q;
    }
  }
  const o = new Uint8ClampedArray(px.length);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let mejor = Infinity, m0 = 0, m1 = 0, m2 = 0;
    for (let k = 0; k < 4; k++) {
      const x0 = Math.max(0, k & 1 ? i : i - r), x1 = Math.min(W, k & 1 ? i + r + 1 : i + 1);
      const y0 = Math.max(0, k & 2 ? j : j - r), y1 = Math.min(H, k & 2 ? j + r + 1 : j + 1);
      const n = (x1 - x0) * (y1 - y0), a = y0 * A + x0, b = y0 * A + x1, c = y1 * A + x0, d = y1 * A + x1;
      const t = (s) => (s[d] - s[b] - s[c] + s[a]) / n;
      const g = t(sumas[3]), v = t(cuadrado) - g * g;
      if (v < mejor) { mejor = v; m0 = t(sumas[0]); m1 = t(sumas[1]); m2 = t(sumas[2]); }
    }
    const p = (j * W + i) * 4;
    o[p] = m0; o[p + 1] = m1; o[p + 2] = m2; o[p + 3] = 255;
  }
  return o;
}

async function estilo({ px, ancho: W, alto: H, estilo }) {
  avisa("trabaja", 0);
  const L = W * H, lado = Math.max(W, H), g = grises(px, L);
  if (estilo === "lapiz" || estilo === "colores") {
    const b = difumina(g, W, H, Math.max(2, Math.round(lado / 130)));
    for (let i = 0; i < L; i++) {
      // Trazo: solo queda oscuro lo que es más oscuro que su entorno. Las sombras grandes se conservan suaves.
      const t = Math.min(1, (g[i] + 1) / (b[i] + 1)) ** 2.6, s = 0.72 + 0.28 * Math.min(1, b[i] / 130), k = i * 4;
      const v = 250 * t * s;
      if (estilo === "lapiz") px[k] = px[k + 1] = px[k + 2] = v;
      else for (let c = 0; c < 3; c++) px[k + c] = Math.min(1, (px[k + c] / 255) * 0.62 + 0.42 + ((px[k + c] - g[i]) / 255) * 0.5) * v;
    }
    return { px };
  }
  const juego = estilo === "videojuego";
  const r = Math.max(2, Math.round(lado / (juego ? 330 : 240)));
  let o = pinta(px, W, H, r);
  avisa("trabaja", 0.5);
  const a = difumina(g, W, H, Math.max(1, Math.round(lado / 900))), b = difumina(g, W, H, Math.max(2, Math.round(lado / 350)));
  const pasos = juego ? 9 : 6;
  for (let i = 0; i < L; i++) {
    const k = i * 4, y = 0.299 * o[k] + 0.587 * o[k + 1] + 0.114 * o[k + 2];
    const e = (y / 255) * pasos, base = Math.floor(e), f = e - base, plano = ((base + 1 / (1 + Math.exp(-(f - 0.5) * 14))) / pasos) * 255;
    const contraste = 128 + (plano - 128) * (juego ? 1.18 : 1.12) + 6;
    const linea = Math.max(0, Math.min(1, (b[i] - a[i] - (juego ? 5 : 3.5)) / (juego ? 9 : 7))), s = juego ? 1.35 : 1.45;
    for (let c = 0; c < 3; c++) px[k + c] = (contraste + (o[k + c] - y) * s + (juego ? [9, 3, -9][c] : 0)) * (1 - linea * (juego ? 0.75 : 0.92));
  }
  return { px };
}

// ---------- Mejorar ----------
// Calcula los puntos negro y blanco de la foto para repartir mejor la luz.
function niveles(px) {
  const h = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < px.length; i += 16) if (px[i + 3] > 10) { h[(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]) | 0]++; n++; }
  let a = 0, b = 255, s = 0;
  while (a < 90 && (s += h[a]) < n * 0.005) a++;
  s = 0;
  while (b > 165 && (s += h[b]) < n * 0.005) b--;
  return [a, b];
}

async function ajustar({ px, ancho: W, alto: H, auto, luz: brillo, contraste, color, nitidez }) {
  avisa("trabaja", 0);
  const L = W * H, [a, b] = auto ? niveles(px) : [0, 255];
  const gamma = 2 ** (-brillo / 60), tabla = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    let v = Math.min(1, Math.max(0, (i - a) / (b - a))) ** gamma;
    v = contraste >= 0 ? v + (v * v * (3 - 2 * v) - v) * (contraste / 60) : 0.5 + (v - 0.5) * (1 + contraste / 130);
    tabla[i] = v * 255;
  }
  const sat = 1 + color / 70;
  let suave = null, g = null;
  if (nitidez > 0) { g = grises(px, L); suave = difumina(g, W, H, Math.max(1, Math.round(Math.max(W, H) / 1600))); }
  for (let i = 0; i < L; i++) {
    const k = i * 4, r = tabla[px[k]], v = tabla[px[k + 1]], z = tabla[px[k + 2]], y = 0.299 * r + 0.587 * v + 0.114 * z;
    const d = g ? (g[i] - suave[i]) * (nitidez / 35) : 0;
    px[k] = y + (r - y) * sat + d; px[k + 1] = y + (v - y) * sat + d; px[k + 2] = y + (z - y) * sat + d;
  }
  return { px };
}

const tareas = { fondo, borrar, aumentar, colorear, anime, estilo, ajustar };

onmessage = async ({ data }) => {
  if (data.tarea === "precarga") {
    // Si falla no pasa nada: se vuelve a intentar al pulsar el botón.
    try { await (data.nombre === "aumentar" ? descarga("aumentar") : sesion(data.nombre)); } catch {}
    return;
  }
  try {
    const r = await tareas[data.tarea](data);
    const mover = [r.alfa?.buffer, r.px?.buffer, ...(r.salidas || []).map((s) => s.buffer)].filter(Boolean);
    postMessage({ tipo: "listo", ...r }, mover);
  } catch (e) {
    postMessage({ tipo: "error", motivo: e?.message === "descarga" || e instanceof TypeError ? "red" : "memoria", detalle: String(e) });
  }
};
