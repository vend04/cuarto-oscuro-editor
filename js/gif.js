import { GIFEncoder, quantize, applyPalette } from "./gifenc.js";
import "./comun.js";
import { guarda } from "./historial.js";

const $ = (s) => document.querySelector(s);
const MAX = 40;
let fotos = [], ocupado = false, direccion = null;
const mensaje = (t, e) => { $("#mensaje").textContent = t; $("#mensaje").classList.toggle("error", !!e); };

function lista() {
  const l = $("#tira-fotos");
  l.replaceChildren(...fotos.map((f, i) => {
    const li = document.createElement("li"), img = new Image(), d = document.createElement("div");
    img.src = f.url; img.alt = `Foto ${i + 1}`;
    for (const [t, n, hace, no] of [["←", "Mover antes", () => fotos.splice(i - 1, 0, ...fotos.splice(i, 1)), i === 0], ["✕", "Quitar", () => { URL.revokeObjectURL(f.url); fotos.splice(i, 1); }], ["→", "Mover después", () => fotos.splice(i + 1, 0, ...fotos.splice(i, 1)), i === fotos.length - 1]]) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = t; b.disabled = !!no; b.setAttribute("aria-label", `${n} la foto ${i + 1}`);
      b.onclick = () => { if (!ocupado) { hace(); lista(); } };
      d.append(b);
    }
    li.append(img, d);
    return li;
  }));
  $("#crear").disabled = fotos.length < 2 || ocupado;
  $("#anadir").textContent = fotos.length ? "Añadir más fotos" : "Elegir fotos";
}

async function anade(archivos) {
  let malas = 0;
  for (const a of archivos) {
    if (fotos.length >= MAX) { mensaje(`Se pueden usar hasta ${MAX} fotos.`, true); break; }
    try {
      const b = await createImageBitmap(a, { imageOrientation: "from-image" }), k = Math.min(1, 1080 / Math.max(b.width, b.height));
      const c = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(b.width * k)), height: Math.max(1, Math.round(b.height * k)) });
      c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
      b.close();
      fotos.push({ c, url: URL.createObjectURL(a) });
    } catch { malas++; }
  }
  if (malas) mensaje(malas === 1 ? "Una foto no se ha podido abrir." : `${malas} fotos no se han podido abrir.`, true);
  else if (fotos.length === 1) mensaje("Añade al menos otra foto.");
  else if (fotos.length < MAX) mensaje("");
  lista();
}

async function crear() {
  if (ocupado || fotos.length < 2) return;
  ocupado = true; lista(); $("#resultado").hidden = true;
  const lado = +$("#tamano").value, p = fotos[0].c, ar = +$("#forma").value || p.width / p.height;
  const w = Math.round(ar >= 1 ? lado : lado * ar), h = Math.round(ar >= 1 ? lado / ar : lado);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h }), g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  const orden = fotos.map((f) => f.c);
  if ($("#vuelta").checked) orden.push(...orden.slice(1, -1).reverse());
  try {
    const gif = GIFEncoder();
    for (let i = 0; i < orden.length; i++) {
      mensaje(`Creando el GIF: ${Math.round((i / orden.length) * 100)} %`);
      await new Promise((r) => setTimeout(r));
      const o = orden[i], e = Math.max(w / o.width, h / o.height);
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      g.drawImage(o, (w - o.width * e) / 2, (h - o.height * e) / 2, o.width * e, o.height * e);
      const { data } = g.getImageData(0, 0, w, h), paleta = quantize(data, 256);
      gif.writeFrame(applyPalette(data, paleta), w, h, { palette: paleta, delay: $("#tiempo").value * 100 });
    }
    gif.finish();
    const b = new Blob([gif.bytes()], { type: "image/gif" });
    if (direccion) URL.revokeObjectURL(direccion);
    direccion = URL.createObjectURL(b);
    $("#resultado img").src = $("#bajar").href = direccion;
    $("#resultado").hidden = false;
    guarda(b, "gif", w, h);
    mensaje(`Listo: ${w} × ${h} px, ${(b.size / 1e6).toFixed(1).replace(".", ",")} MB.`);
  } catch (e) { console.error(e); mensaje("No se ha podido crear el GIF. Prueba con menos fotos o un tamaño menor.", true); }
  ocupado = false; lista();
}

$("#anadir").onclick = () => $("#archivos").click();
$("#archivos").onchange = (e) => { anade([...e.target.files]); e.target.value = ""; };
$("#tiempo").oninput = (e) => ($("#v-tiempo").textContent = (e.target.value / 10).toFixed(1).replace(".", ","));
$("#crear").onclick = crear;
const caja = $("#gif");
caja.ondragover = (e) => { e.preventDefault(); caja.classList.add("encima"); };
caja.ondragleave = () => caja.classList.remove("encima");
caja.ondrop = (e) => { e.preventDefault(); caja.classList.remove("encima"); anade([...e.dataTransfer.files]); };
