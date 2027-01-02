import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import { bajarElResto } from "./marco/porPartes";
import { crearRouter } from "./marco/rutasApp";
import { escucharHistorial } from "./marco/transicion";
import { iniciarTema } from "./tema";
import "./estilos/fuentes.css";
import "./estilos/base.css";
import "./estilos/marco.css";
import "./estilos/piezas.css";
import "./estilos/implemento.css";
import "./estilos/hoy.css";
import "./estilos/nutricion.css";
import "./estilos/cuerpo.css";
import "./estilos/programa.css";
import "./estilos/dia.css";
import "./estilos/ejercicio.css";
import "./estilos/resumen.css";
import "./estilos/trac.css";
import "./estilos/ingreso.css";

iniciarTema();
escucharHistorial(); // antes del router: tiene que marcar la dirección primero

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App router={crearRouter()} />
  </React.StrictMode>
);

// Después de lo que pide la pantalla que se abrió. Safari no tiene requestIdleCallback.
window.addEventListener("load", () => setTimeout(() => void bajarElResto(), 1500));
