// Lo que no hace falta para abrir la app (Hoy y el ingreso), cada cosa en su archivo. Se bajan
// solas un momento después (`bajarElResto`), así que al tocar una sección ya están; y el service
// worker las guarda al instalarse, así que andan sin señal.
const dia = () => import("../pantallas/Dia");
const cuerpo = () => import("../pantallas/cuerpo/Cuerpo");
const ejercicio = () => import("../pantallas/ejercicio/Ejercicio");
const nutricion = () => import("../pantallas/nutricion/Nutricion");
const programa = () => import("../pantallas/Programa");
const resumen = () => import("../pantallas/Resumen");
export const hojas = () => import("../hojas/Hojas");

/** El `lazy` de cada ruta: el router espera el archivo antes de cambiar de pantalla. */
export const pantallas = {
  dia: async () => ({ Component: (await dia()).Dia }),
  cuerpo: async () => ({ Component: (await cuerpo()).Cuerpo }),
  ejercicio: async () => ({ Component: (await ejercicio()).Ejercicio }),
  nutricion: async () => ({ Component: (await nutricion()).Nutricion }),
  programa: async () => ({ Component: (await programa()).Programa }),
  resumen: async () => ({ Component: (await resumen()).Resumen }),
};

/** Si alguna no baja no pasa nada: se vuelve a pedir al entrar. */
export const bajarElResto = (): Promise<unknown> =>
  Promise.allSettled([dia, ejercicio, hojas, programa, resumen, nutricion, cuerpo].map((f) => f()));
