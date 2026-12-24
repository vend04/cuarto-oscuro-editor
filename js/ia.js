// Pide una imagen al servicio de IA. Las fotos se envían reducidas a 512 px.
import { idioma, t } from "./comun.js";
import { SERVICIO_IA } from "./config.js";

const AVISOS = {
  contenido: "Esta petición no se puede hacer. No se permiten desnudos ni contenido sexual, violento o humillante. Si crees que es un error, prueba a escribirlo de otra manera.",
  menor: "Con fotos de menores no se puede cambiar la ropa, el pelo ni el aspecto.",
  persona: "Ya has usado tus imágenes con IA de hoy. Mañana tendrás más. El resto de herramientas siguen sin límite.",
  cuota: "La web ha gastado las imágenes gratis de hoy. Vuelve mañana. El resto de herramientas siguen funcionando.",
  ocupado: "Hay mucha gente usándolo ahora mismo. Espera un momento y vuelve a intentarlo.",
  peso: "La foto pesa demasiado. Prueba con otra.",
  peticion: "Escribe qué quieres cambiar.",
};

const reduce = (c) => new Promise((bien, mal) => {
  const k = Math.min(1, 512 / Math.max(c.width, c.height));
  let o = c;
  while (o.width * k < o.width / 2 && o.width > 1100) { const m = Object.assign(document.createElement("canvas"), { width: o.width >> 1, height: o.height >> 1 }); m.getContext("2d").drawImage(o, 0, 0, m.width, m.height); o = m; }
  const d = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(c.width * k)), height: Math.max(1, Math.round(c.height * k)) }), g = d.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.fillStyle = "#fff"; g.fillRect(0, 0, d.width, d.height);
  g.drawImage(o, 0, 0, d.width, d.height);
  d.toBlob((b) => (b ? bien(b) : mal(new Error("memoria"))), "image/jpeg", 0.93);
});

export async function pideIA({ herramienta, texto, fotos = [], proporcion = 1, senal }) {
  const f = new FormData();
  f.append("herramienta", herramienta);
  f.append("texto", texto);
  f.append("ancho", Math.round(Math.sqrt(1048576 * proporcion)));
  f.append("alto", Math.round(Math.sqrt(1048576 / proporcion)));
  for (const c of fotos) f.append("foto", await reduce(c), "foto.jpg");
  let r;
  try { r = await fetch(SERVICIO_IA, { method: "POST", body: f, signal: senal }); }
  catch (e) { throw Object.assign(new Error(e.name === "AbortError" ? "cancelado" : "ia"), { aviso: "No se ha podido conectar. Revisa tu conexión y vuelve a intentarlo." }); }
  if (!r.ok) {
    const { motivo } = await r.json().catch(() => ({}));
    throw Object.assign(new Error("ia"), { aviso: AVISOS[motivo] || "La IA no ha podido hacerlo. Vuelve a intentarlo." });
  }
  return { blob: await r.blob(), quedan: Number(r.headers.get("x-quedan")) };
}

// Completa lo que ha escrito la persona para que la IA lo entienda mejor.
export async function mejoraTexto(campo, boton, para, mensaje) {
  const texto = campo.value.trim();
  if (texto.length < 3) { mensaje("Escribe primero una idea, aunque sea corta.", true); return campo.focus(); }
  const f = new FormData(), antes = boton.textContent;
  f.append("herramienta", "mejorar"); f.append("para", para); f.append("idioma", idioma); f.append("texto", texto);
  boton.disabled = true; boton.textContent = t("Mejorando…");
  try {
    const r = await fetch(SERVICIO_IA, { method: "POST", body: f }), d = await r.json();
    if (r.ok) { campo.value = d.texto; mensaje(""); }
    else mensaje(d.motivo === "persona" ? "Ya has mejorado muchas peticiones hoy. Puedes generar con tu texto." : AVISOS[d.motivo] || "No se ha podido mejorar. Puedes generar con tu texto.", true);
  } catch { mensaje("No se ha podido conectar. Revisa tu conexión y vuelve a intentarlo.", true); }
  boton.disabled = false; boton.textContent = antes;
}

export async function quedan() {
  try { return (await (await fetch(SERVICIO_IA)).json()).quedan; } catch { return null; }
}
export const textoQuedan = (n) => (n == null || Number.isNaN(n) ? "" : n === 1 ? "Te queda 1 imagen gratis hoy." : `Te quedan ${n} imágenes gratis hoy.`);
