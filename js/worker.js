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

// Aumenta la foto por trozos. El modelo siempre da 4x; para 2x se promedia cada bloque de 2 × 2.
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
        const v = f === 1 ? y[k] : (y[k] + y[k + 1] + y[k + OT] + y[k + OT + 1]) / 4;
        out[d + c] = v * 255;
      }
      out[d + 3] = 255;
    }
    avisa("trabaja", ++hechos / (nx * ny), tipo);
  }
  return { px: out };
}

const tareas = { fondo, borrar, aumentar };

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
