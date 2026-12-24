import "./comun.js";
import { activa, activo, borra, lista, vacia } from "./historial.js";

const $ = (s) => document.querySelector(s);
const caja = $("#creaciones"), hoy = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
let urls = [];
async function pinta() {
  urls.forEach(URL.revokeObjectURL); urls = [];
  let l = [];
  try { l = await lista(); } catch { $("#aviso").textContent = "Este navegador no deja guardar creaciones. Suele pasar en modo privado."; }
  $("#sin-nada").hidden = l.length > 0; $("#borrar-todo").hidden = !l.length;
  caja.replaceChildren(...l.map((c) => {
    const u = URL.createObjectURL(c.blob); urls.push(u);
    const f = document.createElement("figure"), i = new Image(), p = document.createElement("figcaption"), b = document.createElement("div");
    i.src = u; i.alt = c.nombre; i.loading = "lazy";
    p.textContent = `${hoy.format(c.fecha)}, ${c.ancho} × ${c.alto} px`;
    b.className = "fila";
    const baja = Object.assign(document.createElement("a"), { href: u, download: `${c.nombre}-cuarto-oscuro.${c.blob.type.split("/")[1].replace("jpeg", "jpg")}`, textContent: "Descargar", className: "boton" });
    const edita = Object.assign(document.createElement("a"), { href: `/?creacion=${c.id}#editor`, textContent: "Editar", className: "boton" });
    const quita = Object.assign(document.createElement("button"), { type: "button", textContent: "Borrar" });
    quita.onclick = async () => { await borra(c.id); pinta(); };
    b.append(baja, edita, quita); f.append(i, p, b);
    return f;
  }));
}
const todo = $("#borrar-todo");
let seguro = false;
todo.onclick = async () => {
  if (!seguro) { seguro = true; todo.textContent = "¿Seguro? Pulsa otra vez para borrarlas todas"; setTimeout(() => { seguro = false; todo.textContent = "Borrar todas"; }, 5000); return; }
  seguro = false; todo.textContent = "Borrar todas"; await vacia(); pinta();
};
$("#guardar").checked = activo();
$("#guardar").onchange = (e) => activa(e.target.checked);
pinta();
