import { t as tr } from "./comun.js";
import { MODELOS } from "./config.js";
import { guarda as guardaCreacion, una } from "./historial.js";
import { mejoraTexto, pideIA, quedan, textoQuedan } from "./ia.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const editor = $("#editor");
if (editor) inicia();

function inicia() {
  const LADO_MAX = 4096, PIXELES_MAX = 16e6, PESO_MAX = 20 * 1024 * 1024;
  const vista = $("#vista"), pincel = $("#pincel"), antes = $("#antes"), lienzo = $("#lienzo");
  const estado = { original: null, actual: null, historial: [], recorte: null, base: null, relleno: "transparente", imagenFondo: null, herramienta: editor.dataset.herramienta, ocupado: false, escala: 2, calidad: false, estilo: editor.dataset.estilo || "anime", fuerza: "normal", formato: "1:1", relleno2: "ia", modo: editor.dataset.modo || "editar", extras: [], nombre: "foto" };

  const crea = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
  const copia = (c) => { const d = crea(c.width, c.height); d.getContext("2d").drawImage(c, 0, 0); return d; };
  const mb = (b) => Math.round(b / 1e6) + " MB";
  const mensaje = (t, error) => { const m = $("#mensaje"); m.textContent = tr(t) || ""; m.classList.toggle("error", !!error); };

  // ---------- Abrir una foto ----------
  async function abre(archivo, nombre) {
    if (estado.ocupado) return;
    if (archivo.size > PESO_MAX) return mensaje("La foto pesa más de 20 MB. Prueba con una más ligera.", true);
    let bmp;
    try { bmp = await createImageBitmap(archivo, { imageOrientation: "from-image" }); }
    catch { return mensaje("No se puede abrir este archivo. Usa una foto en JPG, PNG o WebP.", true); }
    const k = Math.min(1, LADO_MAX / Math.max(bmp.width, bmp.height), Math.sqrt(PIXELES_MAX / (bmp.width * bmp.height)));
    const c = crea(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    Object.assign(estado, { original: c, actual: c, historial: [], recorte: null, base: null, nombre: (nombre || "foto").replace(/\.[^.]+$/, "") });
    editor.dataset.fase = "foto";
    mensaje(k < 1 ? `La foto se ha reducido a ${c.width} × ${c.height} para que quepa en la memoria.` : "");
    if (estado.herramienta === "mejorar") $("#auto").checked = true;
    pinta();
    precarga();
    previsualiza();
  }

  // ---------- Dibujar en pantalla ----------
  function pinta() {
    const c = estado.actual;
    vista.width = c.width; vista.height = c.height;
    vista.getContext("2d").drawImage(c, 0, 0);
    lienzo.style.setProperty("--ar", c.width / c.height);
    const k = Math.min(1, 1024 / Math.max(c.width, c.height));
    pincel.width = Math.max(1, Math.round(c.width * k)); pincel.height = Math.max(1, Math.round(c.height * k));
    $("#medidas").textContent = `${c.width} × ${c.height} px`;
    const cambiada = c !== estado.original;
    $("#deshacer").disabled = !estado.historial.length;
    $("#descargar").disabled = !cambiada;
    $("#comparar").disabled = !cambiada;
    if (!cambiada) compara(false);
    if (!antes.hidden) pintaAntes();
    paneles();
  }

  function pintaAntes() {
    const o = estado.original;
    // Si la foto ha cambiado de forma, la original se enseña centrada dentro de la nueva.
    const a = estado.actual, distinta = Math.abs(o.width / o.height - a.width / a.height) > 0.01;
    antes.width = distinta ? a.width : o.width; antes.height = distinta ? a.height : o.height;
    const e = Math.min(antes.width / o.width, antes.height / o.height), g = antes.getContext("2d");
    g.fillStyle = "#0f0a0b"; if (distinta) g.fillRect(0, 0, antes.width, antes.height);
    g.drawImage(o, (antes.width - o.width * e) / 2, (antes.height - o.height * e) / 2, o.width * e, o.height * e);
  }

  function compara(si) {
    antes.hidden = $("#corte").hidden = !si;
    $("#comparar").setAttribute("aria-pressed", si);
    editor.classList.toggle("comparando", si);
    if (si) { pintaAntes(); lienzo.style.setProperty("--corte", $("#corte").value + "%"); }
  }

  function guarda() {
    estado.historial.push({ actual: estado.actual, recorte: estado.recorte, base: estado.base, relleno: estado.relleno });
    let total = 0;
    for (let i = estado.historial.length - 1; i >= 0; i--) {
      total += estado.historial[i].actual.width * estado.historial[i].actual.height;
      if (total > 48e6 && i < estado.historial.length - 1) { estado.historial.splice(0, i + 1); break; }
    }
  }

  // ---------- Herramientas ----------
  function paneles() {
    const h = estado.herramienta, c = estado.actual;
    for (const b of $$("[data-elige]")) b.setAttribute("aria-pressed", b.dataset.elige === h);
    for (const p of $$("[data-panel]")) p.hidden = p.dataset.panel !== h;
    for (const b of $$("[data-calidad]")) b.setAttribute("aria-pressed", (b.dataset.calidad === "si") === estado.calidad);
    for (const [k, v] of [["estilo", estado.estilo], ["fuerza", estado.fuerza], ["formato", estado.formato], ["borde", estado.relleno2], ["modo", estado.modo]])
      for (const b of $$(`[data-${k}-op]`)) b.setAttribute("aria-pressed", b.dataset[k + "Op"] === v);
    for (const s of $$("[data-ideas]")) s.hidden = s.dataset.ideas !== estado.modo;
    $("#extras").hidden = estado.modo !== "editar";
    $("#texto-ia").placeholder = $(`[data-ideas=${estado.modo}]`).dataset.ayuda;
    pincel.hidden = h !== "borrar" || !c;
    if (!c) return;
    $("#opciones-fondo").hidden = !estado.recorte;
    $("#hacer-fondo").hidden = !!estado.recorte;
    for (const b of $$("[data-relleno]")) b.setAttribute("aria-pressed", b.dataset.relleno === estado.relleno);
    $("#elige-imagen").setAttribute("aria-pressed", estado.relleno === "imagen");
    const px = c.width * c.height;
    for (const b of $$("[data-escala]")) b.disabled = px * b.dataset.escala ** 2 > PIXELES_MAX;
    const cabe = $$("[data-escala]").filter((b) => !b.disabled).map((b) => +b.dataset.escala);
    if (cabe.length && !cabe.includes(estado.escala)) estado.escala = cabe[cabe.length - 1];
    for (const b of $$("[data-escala]")) b.setAttribute("aria-pressed", !b.disabled && +b.dataset.escala === estado.escala);
    $("#hacer-aumentar").disabled = !cabe.length;
    $("#nota-aumentar").textContent = tr(cabe.length
      ? `Quedará en ${c.width * estado.escala} × ${c.height * estado.escala} px. ${px > 1e6 ? "Con una foto de este tamaño puede tardar varios minutos." : ""}`
      : "Esta foto ya es grande: el resultado pasaría de 16 megapíxeles, el máximo que aguantan muchos móviles.");
  }

  let obrero = null;
  const despierta = () => (obrero ||= new Worker(new URL("./worker.js", import.meta.url), { type: "module" }));

  // Carga la herramienta en cuanto hay una foto, para que esté lista al pulsar el botón.
  function precarga() {
    if (estado.actual) mira();
    if (estado.ocupado || !estado.actual || navigator.connection?.saveData) return;
    const h = estado.herramienta;
    const nombre = {
      fondo: "fondo", aumentar: "aumentar", enfocar: "aumentar", restaurar: "aumentar", colorear: "colorear",
      borrar: estado.calidad ? "borrarCalidad" : "borrar",
      estilos: estado.estilo === "anime" && "anime",
      ampliar: estado.relleno2 === "ia" && "borrarCalidad",
    }[h];
    if (nombre) despierta().postMessage({ tarea: "precarga", nombre });
  }

  function trabaja(datos, mover = []) {
    despierta();
    return new Promise((bien, mal) => {
      cancelar = () => { obrero?.terminate(); obrero = null; mal(new Error("cancelado")); };
      let inicio = 0;
      obrero.onmessage = ({ data }) => {
        if (data.tipo === "listo") return bien(data);
        if (data.tipo === "error") { console.warn(data.detalle); obrero.terminate(); obrero = null; return mal(new Error(data.motivo)); }
        const p = Math.round(data.valor * 100);
        if (data.fase === "descarga") progreso(`Preparando la herramienta, solo la primera vez: ${p} %`, data.valor);
        else if (data.fase === "prepara") progreso("Preparando la herramienta…", null);
        else {
          inicio ||= performance.now();
          const s = data.valor > 0.02 ? ((performance.now() - inicio) / data.valor) * (1 - data.valor) / 1000 : 0;
          const falta = s > 90 ? `, quedan unos ${Math.round(s / 60)} min` : s > 5 ? `, quedan unos ${Math.round(s)} s` : "";
          progreso(data.valor ? `Revelando: ${p} %${falta}` : "Revelando…", data.valor || null);
        }
      };
      obrero.onerror = (e) => { e.preventDefault?.(); obrero?.terminate(); obrero = null; mal(new Error("red")); };
      obrero.postMessage(datos, mover);
    });
  }
  let cancelar = () => {};

  function progreso(texto, valor) {
    $("#estado").textContent = tr(texto);
    const b = $("#barra");
    if (valor == null) b.removeAttribute("value"); else b.value = valor;
  }

  async function ejecuta(fn) {
    if (estado.ocupado || !estado.actual) return;
    estado.ocupado = true;
    compara(false);
    editor.dataset.fase = "revelando";
    mensaje("");
    progreso("Preparando la herramienta…", null);
    while (previa) await new Promise((r) => setTimeout(r, 30));
    const previa_ = estado.actual;
    try { await fn(); if (estado.actual !== previa_) archiva(); }
    catch (e) {
      const t = {
        cancelado: "Cancelado. La foto sigue como estaba.",
        red: "No se ha podido cargar la herramienta. Revisa tu conexión y vuelve a intentarlo.",
        memoria: "A este dispositivo le falta memoria para esta foto. Cierra otras pestañas o prueba con una más pequeña.",
        vacio: "No se distingue un protagonista en la foto. Funciona mejor si destaca sobre el fondo.",
      };
      if (!t[e.message] && !e.aviso) console.error(e);
      mensaje(t[e.message] || e.aviso || "Algo ha fallado. Vuelve a intentarlo.", e.message !== "cancelado");
    }
    estado.ocupado = false;
    editor.dataset.fase = "foto";
    pinta();
  }

  // Guarda el resultado en «Mis creaciones», solo en este navegador.
  let archivada = null;
  function archiva() {
    const c = estado.actual;
    if (archivada === c) return;
    archivada = c;
    const muestra = c.getContext("2d").getImageData(0, 0, c.width, 1).data;
    let clara = !!estado.recorte && estado.relleno === "transparente";
    for (let i = 3; i < muestra.length && !clara; i += 4) clara = muestra[i] < 255;
    c.toBlob((b) => guardaCreacion(b, estado.nombre, c.width, c.height), clara ? "image/png" : "image/jpeg", 0.93);
  }

  // Quitar el fondo
  const quitaFondo = () => ejecuta(async () => {
    const o = estado.actual, m = crea(1024, 1024), g = m.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, 1024, 1024);
    g.imageSmoothingQuality = "high";
    g.drawImage(o, 0, 0, 1024, 1024);
    const px = g.getImageData(0, 0, 1024, 1024).data;
    const r = await trabaja({ tarea: "fondo", px }, [px.buffer]);
    if (r.vacio) throw new Error("vacio");
    const d = new ImageData(1024, 1024);
    for (let i = 0; i < r.alfa.length; i++) d.data[i * 4 + 3] = r.alfa[i];
    g.putImageData(d, 0, 0);
    const rec = copia(o), h = rec.getContext("2d");
    h.imageSmoothingQuality = "high";
    h.globalCompositeOperation = "destination-in";
    h.drawImage(m, 0, 0, rec.width, rec.height);
    guarda();
    Object.assign(estado, { recorte: rec, base: o, relleno: "transparente" });
    componeFondo();
  });

  function componeFondo() {
    const r = estado.recorte, W = r.width, H = r.height;
    if (estado.relleno === "transparente") { estado.actual = r; return; }
    const c = crea(W, H), g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    if (estado.relleno === "desenfocado") {
      let k = crea(W, H); k.getContext("2d").drawImage(estado.base, 0, 0);
      const pasos = [];
      while (Math.max(k.width, k.height) > 40) {
        const n = crea(Math.max(1, k.width >> 1), Math.max(1, k.height >> 1)), q = n.getContext("2d");
        q.imageSmoothingQuality = "high"; q.drawImage(k, 0, 0, n.width, n.height);
        pasos.push(k); k = n;
      }
      while (pasos.length) { const n = pasos.pop(), q = n.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(k, 0, 0, n.width, n.height); k = n; }
      g.drawImage(k, 0, 0);
    } else if (estado.relleno === "imagen" && estado.imagenFondo) {
      const f = estado.imagenFondo, e = Math.max(W / f.width, H / f.height);
      g.drawImage(f, (W - f.width * e) / 2, (H - f.height * e) / 2, f.width * e, f.height * e);
    } else { g.fillStyle = estado.relleno === "color" ? $("#color").value : "#ffffff"; g.fillRect(0, 0, W, H); }
    g.drawImage(r, 0, 0);
    estado.actual = c;
  }
  const cambiaRelleno = (r) => { if (!estado.recorte || estado.ocupado) return; estado.relleno = r; componeFondo(); pinta(); };

  // Borrar objetos: agrupa lo pintado en zonas y rellena cada una con su contexto.
  const borraMarcado = () => {
    const w = pincel.width, h = pincel.height;
    const a = pincel.getContext("2d").getImageData(0, 0, w, h).data;
    const G = 12, gw = Math.ceil(w / G), gh = Math.ceil(h / G), celda = new Uint8Array(gw * gh);
    let hay = false;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 40) { celda[((y / G) | 0) * gw + ((x / G) | 0)] = 1; hay = true; }
    if (!hay) return mensaje("Pinta primero sobre lo que quieres borrar.", true);
    const grupos = [];
    for (let i = 0; i < celda.length; i++) if (celda[i] === 1) {
      const g = { x0: gw, y0: gh, x1: 0, y1: 0 }, cola = [i];
      celda[i] = 2;
      while (cola.length) {
        const p = cola.pop(), cx = p % gw, cy = (p / gw) | 0;
        g.x0 = Math.min(g.x0, cx); g.x1 = Math.max(g.x1, cx + 1); g.y0 = Math.min(g.y0, cy); g.y1 = Math.max(g.y1, cy + 1);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx, ny = cy + dy, q = ny * gw + nx;
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && celda[q] === 1) { celda[q] = 2; cola.push(q); }
        }
      }
      grupos.push(g);
    }
    const marcas = copia(pincel);
    ejecuta(async () => {
      const c = estado.actual, W = c.width, H = c.height, e = W / w;
      const lee = crea(512, 512).getContext("2d", { willReadFrequently: true });
      lee.imageSmoothingQuality = "high";
      const zonas = grupos.map((g) => {
        const bw = (g.x1 - g.x0) * G * e, bh = (g.y1 - g.y0) * G * e;
        const lado = Math.max(256, Math.max(bw, bh) * 2);
        const sw = Math.min(W, lado), sh = Math.min(H, lado);
        const sx = Math.min(W - sw, Math.max(0, (g.x0 * G * e + bw / 2) - sw / 2)), sy = Math.min(H - sh, Math.max(0, (g.y0 * G * e + bh / 2) - sh / 2));
        lee.fillStyle = "#fff"; lee.fillRect(0, 0, 512, 512);
        lee.drawImage(c, sx, sy, sw, sh, 0, 0, 512, 512);
        const px = lee.getImageData(0, 0, 512, 512).data;
        lee.clearRect(0, 0, 512, 512);
        lee.drawImage(marcas, sx / e, sy / e, sw / e, sh / e, 0, 0, 512, 512);
        const m = lee.getImageData(0, 0, 512, 512).data;
        let b = new Uint8Array(512 * 512);
        for (let i = 0; i < b.length; i++) b[i] = m[i * 4 + 3] > 40 ? 255 : 0;
        b = filtra(b, 5, true);
        return { sx, sy, sw, sh, px, mascara: b.map((v) => 255 - v), mezcla: filtra(filtra(b, 2, true), 2, false) };
      });
      const r = await trabaja({ tarea: "borrar", calidad: estado.calidad, zonas: zonas.map(({ px, mascara }) => ({ px, mascara })) });
      const n = copia(c), g = n.getContext("2d");
      g.imageSmoothingQuality = "high";
      r.salidas.forEach((s, i) => {
        const z = zonas[i];
        for (let k = 0; k < z.mezcla.length; k++) s[k * 4 + 3] = z.mezcla[k];
        const p = crea(512, 512);
        p.getContext("2d").putImageData(new ImageData(s, 512, 512), 0, 0);
        g.globalCompositeOperation = "source-atop";
        g.drawImage(p, z.sx, z.sy, z.sw, z.sh);
      });
      guarda();
      Object.assign(estado, { actual: n, recorte: null, base: null });
    });
  };

  // Ensancha (máximo) o suaviza (media) una máscara de 512 × 512, primero en horizontal y luego en vertical.
  function filtra(b, r, maximo) {
    const N = 512;
    let o = b;
    for (const [paso, salto] of [[1, N], [N, 1]]) {
      const s = new Uint8Array(N * N);
      for (let l = 0; l < N; l++) for (let i = 0; i < N; i++) {
        let v = 0;
        for (let k = -r; k <= r; k++) {
          const q = o[l * salto + Math.min(N - 1, Math.max(0, i + k)) * paso];
          v = maximo ? Math.max(v, q) : v + q;
        }
        s[l * salto + i * paso] = maximo ? v : v / (2 * r + 1);
      }
      o = s;
    }
    return o;
  }

  // Aumentar resolución
  const aumenta = () => ejecuta(async () => {
    const c = estado.actual, W = c.width, H = c.height, e = estado.escala;
    const px = c.getContext("2d").getImageData(0, 0, W, H).data;
    let transparente = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 255) { transparente = true; break; }
    const r = await trabaja({ tarea: "aumentar", px, ancho: W, alto: H, escala: e }, [px.buffer]);
    const n = crea(W * e, H * e), g = n.getContext("2d");
    g.putImageData(new ImageData(r.px, W * e, H * e), 0, 0);
    if (transparente) {
      g.globalCompositeOperation = "destination-in";
      g.imageSmoothingQuality = "high";
      g.drawImage(c, 0, 0, W * e, H * e);
    }
    guarda();
    Object.assign(estado, { actual: n, recorte: null, base: null });
  });

  // Trabaja sobre una copia de la foto a otro tamaño y devuelve el lienzo.
  const reducida = (c, w, h) => {
    const d = crea(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), g = d.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    // Para reducir mucho sin dientes de sierra, se baja a mitades.
    let o = c;
    while (o.width > d.width * 2) { const m = crea(o.width >> 1, o.height >> 1), q = m.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(o, 0, 0, m.width, m.height); o = m; }
    g.drawImage(o, 0, 0, d.width, d.height);
    return d;
  };
  const pixeles = (c) => c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const lienzoDe = (px, w, h) => { const c = crea(w, h); c.getContext("2d").putImageData(new ImageData(px, w, h), 0, 0); return c; };
  // Devuelve el resultado al tamaño indicado y conserva la transparencia de la foto de partida.
  const termina = (r, o, w = o.width, h = o.height) => {
    const n = reducida(r, w, h), g = n.getContext("2d");
    g.globalCompositeOperation = "destination-in";
    g.drawImage(o, 0, 0, w, h);
    return n;
  };
  const cambia = (n) => { guarda(); Object.assign(estado, { actual: n, recorte: null, base: null }); };

  async function enfocada(o, divisor) {
    const k = Math.min(1 / divisor, Math.sqrt(4e6 / (o.width * o.height)));
    const m = reducida(o, o.width * k, o.height * k), escala = divisor === 4 ? 4 : 2, px = pixeles(m);
    const r = await trabaja({ tarea: "aumentar", px, ancho: m.width, alto: m.height, escala }, [px.buffer]);
    return termina(lienzoDe(r.px, m.width * escala, m.height * escala), o);
  }
  const enfoca = () => ejecuta(async () => cambia(await enfocada(estado.actual, estado.fuerza === "mucho" ? 4 : 2)));

  async function coloreada(o) {
    const px = pixeles(o), mini = pixeles(reducida(o, 512, 512));
    const r = await trabaja({ tarea: "colorear", px, mini, ancho: o.width, alto: o.height }, [px.buffer]);
    return termina(lienzoDe(r.px, o.width, o.height), o);
  }
  const colorea = () => ejecuta(async () => cambia(await coloreada(estado.actual)));

  const restaura = () => ejecuta(async () => {
    const o = estado.actual, color = $("#restaurar-color").checked;
    const n = await enfocada(o, 2), px = pixeles(n);
    const r = await trabaja({ tarea: "ajustar", px, ancho: n.width, alto: n.height, auto: true, luz: 0, contraste: 6, color: 0, nitidez: 0 }, [px.buffer]);
    const m = termina(lienzoDe(r.px, n.width, n.height), o);
    // El color va al final, para que el contraste no lo exagere.
    cambia(color ? await coloreada(m) : m);
  });

  const aplicaEstilo = () => ejecuta(async () => {
    const o = estado.actual, anime = estado.estilo === "anime";
    const k = Math.min(anime ? 4 : 1, (anime ? 1024 : 2000) / Math.max(o.width, o.height));
    const m = anime ? reducida(o, Math.max(256, Math.round((o.width * k) / 32) * 32), Math.max(256, Math.round((o.height * k) / 32) * 32)) : reducida(o, o.width * k, o.height * k);
    const px = pixeles(m);
    const r = await trabaja({ tarea: anime ? "anime" : "estilo", estilo: estado.estilo, px, ancho: m.width, alto: m.height }, [px.buffer]);
    const c = lienzoDe(r.px, m.width, m.height);
    const f = Math.max(1, Math.min(m.width, m.height) / Math.min(o.width, o.height));
    cambia(termina(c, o, Math.round(o.width * f), Math.round(o.height * f)));
  });

  // Editar escribiendo: es la única herramienta que envía la foto, reducida, a un servicio externo.
  const ponQuedan = (n) => ($("#quedan").textContent = tr(textoQuedan(n)));
  let preguntado = false;
  const mira = () => { if (!preguntado && estado.herramienta === "ia") { preguntado = true; quedan().then(ponQuedan); } };
  const edita = () => {
    const texto = $("#texto-ia").value.trim();
    if (texto.length < 3) { mensaje("Escribe qué quieres cambiar o pulsa una idea.", true); return $("#texto-ia").focus(); }
    ejecuta(async () => {
      const o = estado.actual, corte = new AbortController();
      cancelar = () => corte.abort();
      progreso("Revelando. Suele tardar unos segundos…", null);
      const r = await pideIA({ herramienta: estado.modo, texto, fotos: [o, ...(estado.modo === "editar" ? estado.extras : [])], proporcion: Math.min(2, Math.max(0.5, o.width / o.height)), senal: corte.signal });
      ponQuedan(r.quedan);
      const b = await createImageBitmap(r.blob), c = crea(b.width, b.height);
      c.getContext("2d").drawImage(b, 0, 0);
      cambia(c);
    });
  };
  function pintaExtras() {
    $("#lista-extras").replaceChildren(...estado.extras.map((c, i) => {
      const b = document.createElement("button"), m = reducida(c, 56, 56 * c.height / c.width);
      b.type = "button"; b.title = tr("Quitar"); b.setAttribute("aria-label", tr(`Quitar la foto ${i + 2}`));
      b.append(m, tr(`Foto ${i + 2}`) + " ✕");
      b.onclick = () => { estado.extras.splice(i, 1); pintaExtras(); };
      return b;
    }));
    $("#anade-extra").disabled = estado.extras.length >= 2;
  }

  // Mejorar: vista previa en pequeño mientras se mueven los controles y foto completa al aplicar.
  const ajustes = () => ({ auto: $("#auto").checked, luz: +$("#a-luz").value, contraste: +$("#a-contraste").value, color: +$("#a-color").value, nitidez: +$("#a-nitidez").value });
  let previa = 0, pendiente = false;
  async function previsualiza() {
    if (estado.ocupado || !estado.actual || estado.herramienta !== "mejorar") return;
    if (previa) { pendiente = true; return; }
    previa = 1;
    const o = estado.actual, k = Math.min(1, 900 / Math.max(o.width, o.height)), m = reducida(o, o.width * k, o.height * k), px = pixeles(m);
    try {
      const r = await trabaja({ tarea: "ajustar", px, ancho: m.width, alto: m.height, ...ajustes() }, [px.buffer]);
      if (estado.actual === o && !estado.ocupado && estado.herramienta === "mejorar") {
        vista.width = m.width; vista.height = m.height;
        vista.getContext("2d").drawImage(termina(lienzoDe(r.px, m.width, m.height), m), 0, 0);
      }
    } catch {}
    previa = 0;
    if (pendiente) { pendiente = false; previsualiza(); }
  }
  const mejora = () => ejecuta(async () => {
    const o = estado.actual, px = pixeles(o);
    const r = await trabaja({ tarea: "ajustar", px, ancho: o.width, alto: o.height, ...ajustes() }, [px.buffer]);
    cambia(termina(lienzoDe(r.px, o.width, o.height), o));
    $("#auto").checked = false;
    for (const i of $$("#ajustes input[type=range]")) i.value = 0;
  });

  // Ampliar los bordes: coloca la foto en un lienzo con otra forma y rellena lo que falta.
  const amplia = () => {
    const o = estado.actual;
    if (!o) return;
    const [a, b] = estado.formato.split(":").map(Number), ar = a / b;
    let W = o.width, H = o.height;
    if (W / H < ar) W = Math.round(H * ar); else H = Math.round(W / ar);
    if (Math.abs(W - o.width) < 4 && Math.abs(H - o.height) < 4) return mensaje("La foto ya tiene ese formato. Elige otro.", true);
    if (W * H > PIXELES_MAX) return mensaje("El resultado sería demasiado grande para la memoria. Elige otro formato.", true);
    ejecuta(async () => {
      const x = Math.round((W - o.width) / 2), y = Math.round((H - o.height) / 2), n = crea(W, H), g = n.getContext("2d");
      g.imageSmoothingQuality = "high";
      if (estado.relleno2 === "ia") {
        const c = crea(W, H), q = c.getContext("2d");
        q.fillStyle = "#777"; q.fillRect(0, 0, W, H); q.drawImage(o, x, y);
        const m = new Uint8Array(512 * 512), px0 = (x / W) * 512, py0 = (y / H) * 512;
        for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) m[j * 512 + i] = i >= Math.ceil(px0) + (x ? 2 : 0) && i < Math.floor(512 - px0) - (x ? 2 : 0) && j >= Math.ceil(py0) + (y ? 2 : 0) && j < Math.floor(512 - py0) - (y ? 2 : 0) ? 255 : 0;
        const r = await trabaja({ tarea: "borrar", calidad: true, zonas: [{ px: pixeles(reducida(c, 512, 512)), mascara: m }] });
        g.drawImage(lienzoDe(r.salidas[0], 512, 512), 0, 0, W, H);
      } else {
        const f = reducida(o, o.width / Math.max(1, Math.max(o.width, o.height) / 40), o.height / Math.max(1, Math.max(o.width, o.height) / 40));
        const e = Math.max(W / f.width, H / f.height) * 1.15;
        let k = f;
        for (let t = f.width * 2; t < W; t *= 2) { const z = crea(t, Math.round((t * f.height) / f.width)), v = z.getContext("2d"); v.imageSmoothingQuality = "high"; v.drawImage(k, 0, 0, z.width, z.height); k = z; }
        g.drawImage(k, (W - f.width * e) / 2, (H - f.height * e) / 2, f.width * e, f.height * e);
      }
      // La foto original se pega encima, con un borde suave para que no se note la unión.
      const t = copia(o), d = t.getContext("2d"), s = estado.relleno2 === "ia" ? Math.max(3, Math.round(Math.max(W, H) / 110)) : 0;
      if (s) {
        d.globalCompositeOperation = "destination-out";
        for (const [x0, y0, x1, y1, rx, ry, rw, rh, si] of [[0, 0, s, 0, 0, 0, s, t.height, x], [t.width, 0, t.width - s, 0, t.width - s, 0, s, t.height, x], [0, 0, 0, s, 0, 0, t.width, s, y], [0, t.height, 0, t.height - s, 0, t.height - s, t.width, s, y]]) if (si) {
          const l = d.createLinearGradient(x0, y0, x1, y1);
          l.addColorStop(0, "#000"); l.addColorStop(1, "#0000");
          d.fillStyle = l; d.fillRect(rx, ry, rw, rh);
        }
      }
      g.drawImage(t, x, y);
      cambia(n);
    });
  };

  // ---------- Pincel ----------
  let ultimo = null;
  const punto = (ev) => { const r = pincel.getBoundingClientRect(); return [((ev.clientX - r.left) / r.width) * pincel.width, ((ev.clientY - r.top) / r.height) * pincel.height, pincel.width / r.width]; };
  const traza = (ev) => {
    const [x, y, k] = punto(ev), g = pincel.getContext("2d");
    g.strokeStyle = "#ff4b2b"; g.lineCap = g.lineJoin = "round"; g.lineWidth = $("#grosor").value * k;
    g.beginPath(); g.moveTo(...(ultimo || [x, y])); g.lineTo(x + 0.01, y); g.stroke();
    ultimo = [x, y];
  };
  pincel.addEventListener("pointerdown", (ev) => { if (estado.ocupado) return; pincel.setPointerCapture(ev.pointerId); ultimo = null; traza(ev); mensaje(""); });
  pincel.addEventListener("pointermove", (ev) => {
    const r = lienzo.getBoundingClientRect(), a = $("#aro");
    a.style.cssText = `width:${$("#grosor").value}px;height:${$("#grosor").value}px;left:${ev.clientX - r.left}px;top:${ev.clientY - r.top}px`;
    if (ultimo && ev.buttons) for (const e of ev.getCoalescedEvents?.() || [ev]) traza(e);
  });
  for (const t of ["pointerup", "pointercancel"]) pincel.addEventListener(t, () => (ultimo = null));

  // ---------- Botones ----------
  const entrada = $("#archivo");
  $$("[data-abrir]").forEach((b) => b.addEventListener("click", () => entrada.click()));
  entrada.addEventListener("change", () => { if (entrada.files[0]) abre(entrada.files[0], entrada.files[0].name); entrada.value = ""; });
  $$("[data-prueba]").forEach((b) => b.addEventListener("click", async () => {
    try { abre(await (await fetch(b.dataset.prueba)).blob(), b.dataset.nombre); } catch { mensaje("No se ha podido abrir la foto de prueba.", true); }
  }));
  for (const t of ["dragenter", "dragover"]) editor.addEventListener(t, (e) => { e.preventDefault(); editor.classList.add("encima"); });
  for (const t of ["dragleave", "drop"]) editor.addEventListener(t, (e) => { e.preventDefault(); if (t === "drop" || !editor.contains(e.relatedTarget)) editor.classList.remove("encima"); });
  editor.addEventListener("drop", (e) => { const f = e.dataTransfer.files[0]; if (f) abre(f, f.name); });
  addEventListener("paste", (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) abre(f, "foto"); });

  $$("[data-elige]").forEach((b) => b.addEventListener("click", () => { if (estado.ocupado) return; estado.herramienta = b.dataset.elige; mensaje(""); compara(false); if (estado.actual) pinta(); else paneles(); precarga(); previsualiza(); }));
  $("#hacer-fondo").addEventListener("click", quitaFondo);
  $("#hacer-borrar").addEventListener("click", borraMarcado);
  $("#hacer-aumentar").addEventListener("click", aumenta);
  $("#hacer-ia").addEventListener("click", edita);
  $("#mejora-ia").addEventListener("click", () => mejoraTexto($("#texto-ia"), $("#mejora-ia"), "editar", mensaje));
  $$("[data-idea]").forEach((b) => b.addEventListener("click", () => { $("#texto-ia").value = b.dataset.idea; mensaje(""); }));
  $("#anade-extra").addEventListener("click", () => $("#archivo-extra").click());
  $("#archivo-extra").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { const b = await createImageBitmap(f, { imageOrientation: "from-image" }), k = Math.min(1, 1024 / Math.max(b.width, b.height)), c = crea(Math.round(b.width * k), Math.round(b.height * k)); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); estado.extras.push(c); pintaExtras(); }
    catch { mensaje("No se puede abrir este archivo. Usa una foto en JPG, PNG o WebP.", true); }
  });
  $("#hacer-enfocar").addEventListener("click", enfoca);
  $("#hacer-colorear").addEventListener("click", colorea);
  $("#hacer-restaurar").addEventListener("click", restaura);
  $("#hacer-estilo").addEventListener("click", aplicaEstilo);
  $("#hacer-mejorar").addEventListener("click", mejora);
  $("#hacer-ampliar").addEventListener("click", amplia);
  $("#ajustes").addEventListener("input", previsualiza);
  for (const [k, campo] of [["estilo", "estilo"], ["fuerza", "fuerza"], ["formato", "formato"], ["borde", "relleno2"], ["modo", "modo"]])
    $$(`[data-${k}-op]`).forEach((b) => b.addEventListener("click", () => { estado[campo] = b.dataset[k + "Op"]; if (k === "modo") $("#texto-ia").value = ""; mensaje(""); paneles(); precarga(); }));
  $("#limpiar").addEventListener("click", () => pincel.getContext("2d").clearRect(0, 0, pincel.width, pincel.height));
  $$("[data-escala]").forEach((b) => b.addEventListener("click", () => { estado.escala = +b.dataset.escala; paneles(); }));
  $$("[data-calidad]").forEach((b) => b.addEventListener("click", () => { estado.calidad = b.dataset.calidad === "si"; paneles(); precarga(); }));
  $$("[data-relleno]").forEach((b) => b.addEventListener("click", () => cambiaRelleno(b.dataset.relleno)));
  $("#color").addEventListener("input", () => cambiaRelleno("color"));
  $("#elige-imagen").addEventListener("click", () => $("#archivo-fondo").click());
  $("#archivo-fondo").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try { estado.imagenFondo = await createImageBitmap(f); cambiaRelleno("imagen"); } catch { mensaje("No se puede abrir este archivo. Usa una foto en JPG, PNG o WebP.", true); }
  });
  $("#cancelar").addEventListener("click", () => cancelar());
  $("#deshacer").addEventListener("click", () => { if (estado.ocupado || !estado.historial.length) return; Object.assign(estado, estado.historial.pop()); mensaje(""); pinta(); previsualiza(); });
  $("#comparar").addEventListener("click", () => compara(antes.hidden));
  $("#corte").addEventListener("input", (e) => lienzo.style.setProperty("--corte", e.target.value + "%"));
  $("#descargar").addEventListener("click", () => {
    archiva();
    const jpg = $("#formato").value === "jpg";
    let c = estado.actual;
    if (jpg) { const j = crea(c.width, c.height), g = j.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, j.width, j.height); g.drawImage(c, 0, 0); c = j; }
    c.toBlob((b) => {
      if (!b) return mensaje("No se ha podido guardar la foto. Prueba en JPG.", true);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `${estado.nombre}-cuarto-oscuro.${jpg ? "jpg" : "png"}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }, jpg ? "image/jpeg" : "image/png", 0.93);
  });

  for (const e of $$("[data-peso]")) e.textContent = mb(MODELOS[e.dataset.peso].bytes);
  paneles();

  // Abre una creación guardada: /?creacion=número
  const id = Number(new URLSearchParams(location.search).get("creacion"));
  if (id) una(id).then((c) => c && abre(c.blob, c.nombre)).catch(() => {});
}
