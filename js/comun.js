// Lo que comparten todas las páginas: idioma, menús, tema claro u oscuro y contacto.
import { CONTACTO } from "./config.js";

export const idioma = document.documentElement.lang || "es";
const { exactas, patrones } = idioma === "es" ? { exactas: {}, patrones: [] } : (await import(`./idiomas/${idioma}.js`)).default;
export function t(s) {
  if (!s || idioma === "es") return s;
  if (exactas[s]) return exactas[s];
  for (const [r, a] of patrones) if (r.test(s)) return s.replace(r, a);
  return s;
}

const $$ = (s) => [...document.querySelectorAll(s)];

// Menús de la cabecera: solo uno abierto, y se cierran al pulsar fuera o con Escape.
const menus = $$(".menu"), cierra = (menos) => menus.forEach((m) => m !== menos && (m.open = false));
menus.forEach((m) => m.addEventListener("toggle", () => m.open && cierra(m)));
addEventListener("click", (e) => { if (!e.target.closest(".menu")) cierra(); });
addEventListener("keydown", (e) => { if (e.key === "Escape") cierra(); });

const tema = document.querySelector("#tema");
tema?.addEventListener("click", () => {
  const claro = document.documentElement.dataset.tema !== "claro";
  document.documentElement.dataset.tema = claro ? "claro" : "oscuro";
  tema.setAttribute("aria-pressed", claro);
  try { localStorage.setItem("tema", claro ? "claro" : "oscuro"); } catch {}
});
tema?.setAttribute("aria-pressed", document.documentElement.dataset.tema === "claro");

if (CONTACTO) for (const e of $$("[data-contacto]")) {
  const a = document.createElement("a");
  a.href = "mailto:" + CONTACTO;
  a.textContent = CONTACTO;
  e.append(t("Contacto:") + " ", a);
  e.hidden = false;
}
