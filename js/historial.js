// Mis creaciones: se guardan solo en este navegador, en IndexedDB.
const MAX = 40;
let base = null;
const abre = () => (base ||= new Promise((bien, mal) => {
  const p = indexedDB.open("cuarto-oscuro", 1);
  p.onupgradeneeded = () => p.result.createObjectStore("creaciones", { keyPath: "id", autoIncrement: true });
  p.onsuccess = () => bien(p.result);
  p.onerror = () => { base = null; mal(p.error); };
}));
const pide = async (modo, fn) => {
  const s = (await abre()).transaction("creaciones", modo).objectStore("creaciones"), p = fn(s);
  return new Promise((bien, mal) => { p.onsuccess = () => bien(p.result); p.onerror = () => mal(p.error); });
};
export const activo = () => { try { return localStorage.getItem("historial") !== "no"; } catch { return true; } };
export const activa = (si) => { try { localStorage.setItem("historial", si ? "si" : "no"); } catch {} };
export const lista = async () => (await pide("readonly", (s) => s.getAll())).reverse();
export const una = (id) => pide("readonly", (s) => s.get(id));
export const borra = (id) => pide("readwrite", (s) => s.delete(id));
export const vacia = () => pide("readwrite", (s) => s.clear());
export async function guarda(blob, nombre, ancho, alto) {
  if (!activo() || !blob) return;
  try {
    await pide("readwrite", (s) => s.add({ blob, nombre, ancho, alto, fecha: Date.now() }));
    const claves = await pide("readonly", (s) => s.getAllKeys());
    for (const k of claves.slice(0, Math.max(0, claves.length - MAX))) await borra(k);
  } catch (e) { console.warn("No se ha podido guardar en Mis creaciones", e); }
}
