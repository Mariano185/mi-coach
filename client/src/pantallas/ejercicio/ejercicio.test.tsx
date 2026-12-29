// Cargar una serie: cuándo se guarda sola y cuándo pasa a la que sigue.
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  abrirApp,
  avanzar,
  cambiarVisibilidad,
  campo,
  elegirSerie,
  enfocar,
  enTabla,
  escribir,
  PESO,
  REPS,
  RPE,
  serieElegida,
  soltar,
  teclear,
  tocar,
} from "../../test/app";
import { crearServidor, RUTAS, type Servidor } from "../../test/servidor";

let servidor: Servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
});
afterEach(() => {
  cambiarVisibilidad("visible");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const enviado = () => servidor.pedidos.map(({ set_id, body: { cargada_en: _, ...v } }) => ({ set_id, ...v }));
const enServidor = (id: number) => {
  const { real_peso, real_reps, real_rpe } = servidor.series.find((s) => s.id === id)!;
  return { real_peso, real_reps, real_rpe };
};

describe("lo que se ve al entrar", () => {
  it("el peso viene puesto con el objetivo; reps y RPE vacíos, con el objetivo en gris", async () => {
    await abrirApp(RUTAS.banca);
    expect(serieElegida()).toBe(1);
    expect(campo(PESO).value).toBe("100");
    expect([campo(REPS).value, campo(REPS).placeholder]).toEqual(["", "5"]);
    expect([campo(RPE).value, campo(RPE).placeholder]).toEqual(["", "8"]);
  });

  it("si la serie anterior pedía lo mismo, viene puesto el peso que se usó; si no, el objetivo", async () => {
    Object.assign(servidor.series[0], { real_peso: 97.5, real_reps: 5, real_rpe: 8, hecha: 1 });
    servidor.series[2].target_peso = 80;
    await abrirApp(RUTAS.banca);
    expect(serieElegida()).toBe(2);
    expect(campo(PESO).value).toBe("97,5");
    elegirSerie(3);
    expect(campo(PESO).value).toBe("80");
  });

  it("sin objetivos numéricos muestra los textos del coach", async () => {
    servidor.pide = { reps_text: "3×8-12", carga_text: "liviano", rpe_text: "7-8" };
    for (const s of servidor.series) Object.assign(s, { target_peso: null, target_reps: null, target_rpe: null });
    await abrirApp(RUTAS.banca);
    expect(screen.getByText(/Serie 1 de 3\. Objetivo: 3×8-12, liviano, RPE 7-8/)).toBeTruthy();
    expect(campo(PESO).value).toBe("");
    tocar("Subir reps");
    expect(campo(REPS).value).toBe("8");
  });
});

describe("escribir y ajustar", () => {
  it("el primer toque de − o + en un campo vacío pone el objetivo, y los siguientes suman", async () => {
    await abrirApp(RUTAS.banca);
    tocar("Bajar reps");
    expect(campo(REPS).value).toBe("5");
    tocar("Bajar reps");
    expect(campo(REPS).value).toBe("4");
    tocar("Subir rpe");
    tocar("Subir rpe");
    expect(campo(RPE).value).toBe("8,5");
  });

  it("Enter pasa de peso a reps y de reps a RPE", async () => {
    await abrirApp(RUTAS.banca);
    enfocar(PESO);
    fireEvent.keyDown(campo(PESO), { key: "Enter" });
    expect(document.activeElement).toBe(campo(REPS));
    fireEvent.keyDown(campo(REPS), { key: "Enter" });
    expect(document.activeElement).toBe(campo(RPE));
  });

  it.each([
    [RPE, "11", /El RPE va de 1 a 10/],
    [RPE, "0", /El RPE va de 1 a 10/],
    [REPS, "51", /Las reps van de 1 a 50/],
    [REPS, "0", /Las reps van de 1 a 50/],
    [REPS, "4,5", /sin decimales/],
    [PESO, "abc", /El peso va de 0 a 999/],
  ])("%s %s: avisa y no guarda", async (nombre, valor, aviso) => {
    await abrirApp(RUTAS.banca);
    await escribir(nombre, valor);
    expect(screen.getByText(aviso).textContent).toMatch(/No se guarda/);
    await avanzar(5_000);
    expect(servidor.pedidos).toEqual([]);
    expect(campo(nombre).value).toBe(valor);
  });
});

describe("se guarda solo", () => {
  it("medio segundo después del último cambio, aunque el campo siga en foco", async () => {
    await abrirApp(RUTAS.banca);
    enfocar(REPS);
    teclear(REPS, "1");
    await avanzar(300);
    teclear(REPS, "12");
    await avanzar(300);
    expect(servidor.pedidos).toEqual([]);
    await avanzar(200);
    // Con reps, también va el peso que estaba a la vista.
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100, real_reps: 12 }]);
  });

  it("al cambiar de serie", async () => {
    await abrirApp(RUTAS.banca);
    teclear(REPS, "4");
    elegirSerie(3);
    await avanzar(10);
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100, real_reps: 4 }]);
    expect(campo(REPS).value).toBe("");
  });

  it("al salir de la pantalla", async () => {
    await abrirApp(RUTAS.banca);
    teclear(REPS, "4");
    fireEvent.click(screen.getByRole("link", { name: "Volver al día" }));
    await avanzar(50);
    expect(screen.queryByLabelText(REPS)).toBeNull();
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100, real_reps: 4 }]);
  });

  it("al pasar a otro ejercicio", async () => {
    await abrirApp(RUTAS.banca);
    teclear(REPS, "4");
    fireEvent.click(screen.getByRole("link", { name: /Remo/ }));
    await avanzar(50);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Remo");
    expect(campo(REPS).value).toBe("");
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100, real_reps: 4 }]);
  });

  it("al ocultar la app", async () => {
    await abrirApp(RUTAS.banca);
    teclear(REPS, "4");
    cambiarVisibilidad("hidden");
    await avanzar(10);
    expect(enviado()).toEqual([{ set_id: 1, real_peso: 100, real_reps: 4 }]);
  });
});

describe("pasa sola a la que sigue", () => {
  it("con peso, reps y RPE, 1,8 s después del último cambio", async () => {
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await avanzar(1_200);
    expect(serieElegida()).toBe(1);
    await avanzar(200);
    expect(serieElegida()).toBe(2);
    expect(campo(REPS).value).toBe("");
  });

  it("si el coach pidió RPE y falta, la serie se guarda pero no pasa", async () => {
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    await avanzar(10_000);
    expect(enServidor(1)).toEqual({ real_peso: 100, real_reps: 5, real_rpe: null });
    expect(serieElegida()).toBe(1);
    expect(screen.getByText(/Con el RPE sale el e1RM/)).toBeTruthy();
  });

  it("alcanza con que lo pida en el texto del ejercicio", async () => {
    for (const s of servidor.series) s.target_rpe = null;
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    await avanzar(10_000);
    expect(serieElegida()).toBe(1);
  });

  it("si no lo pidió, alcanza con peso y reps", async () => {
    servidor.pide = { rpe_text: "-" };
    for (const s of servidor.series) s.target_rpe = null;
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    await avanzar(1_800);
    expect(serieElegida()).toBe(2);
  });

  it("nunca con un campo en foco: espera a que se suelte", async () => {
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    enfocar(RPE);
    teclear(RPE, "8");
    await avanzar(10_000);
    expect(serieElegida()).toBe(1);
    soltar();
    await avanzar(1_900);
    expect(serieElegida()).toBe(2);
  });

  it("un toque recién cambiada la serie era para la anterior: no cuenta", async () => {
    await abrirApp(RUTAS.banca);
    await escribir(REPS, "5");
    tocar("Subir rpe");
    await avanzar(1_900);
    expect(serieElegida()).toBe(2);
    tocar("Subir rpe");
    expect(campo(RPE).value).toBe("");
    await avanzar(500);
    tocar("Subir rpe");
    expect(campo(RPE).value).toBe("8");
  });

  it("corregir una serie que ya estaba completa la guarda sin moverse de ahí", async () => {
    Object.assign(servidor.series[0], { real_peso: 100, real_reps: 5, real_rpe: 8, hecha: 1 });
    await abrirApp(RUTAS.banca);
    elegirSerie(1);
    await escribir(REPS, "6");
    await avanzar(10_000);
    expect(enServidor(1).real_reps).toBe(6);
    expect(serieElegida()).toBe(1);
  });

  it("vuelve a la que se salteó, y al terminar el ejercicio ofrece el siguiente sin cambiar solo", async () => {
    for (const s of servidor.series.slice(0, 3)) Object.assign(s, { real_peso: 100, real_reps: 5, real_rpe: 8, hecha: 1 });
    Object.assign(servidor.series[0], { real_peso: null, real_reps: null, real_rpe: null, hecha: 0 });
    Object.assign(servidor.series[2], { real_peso: null, real_reps: null, real_rpe: null, hecha: 0 });
    await abrirApp(RUTAS.banca);
    elegirSerie(3);
    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await avanzar(1_400);
    expect(serieElegida()).toBe(1);
    expect(screen.queryByText("Sigue")).toBeNull();

    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await avanzar(10_000);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Banca");
    fireEvent.click(screen.getByRole("link", { name: "Sigue Remo" }));
    await avanzar(50);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Remo");
  });

  it("al completar el día lleva al resumen", async () => {
    for (const s of servidor.series.slice(0, 3)) Object.assign(s, { real_peso: 100, real_reps: 5, real_rpe: 8, hecha: 1 });
    await abrirApp(RUTAS.remo);
    await escribir(REPS, "5");
    await escribir(RPE, "8");
    await avanzar(1_500);
    expect(window.location.pathname).toBe(RUTAS.resumen);
  });
});

describe("el Récord", () => {
  const cartel = () => screen.queryByRole("alertdialog");
  const completar = async (rpe = "8") => {
    await escribir(REPS, "5");
    await escribir(RPE, rpe);
  };
  beforeEach(() => {
    servidor.mejorE1rm = 120; // 100 kg devuelve 123,5
  });

  it("aparece después de soltar los campos y antes de pasar a la que sigue", async () => {
    await abrirApp(RUTAS.banca);
    await completar();
    enfocar(RPE);
    await avanzar(4_000);
    expect(cartel()).toBeNull();
    soltar();
    await avanzar(2_000);
    expect(cartel()!.textContent).toContain("123,5 kg");
    expect(cartel()!.textContent).toContain("El anterior era 120 kg");
    expect(serieElegida()).toBe(1);
    await avanzar(5_500);
    expect(cartel()).toBeNull();
    expect(serieElegida()).toBe(2);
  });

  it("tocarlo lo cierra y sigue", async () => {
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(2_000);
    tocar("Seguir");
    expect(cartel()).toBeNull();
    expect(serieElegida()).toBe(2);
  });

  it("no se repite al corregir la misma serie, ni en otra apertura de la app", async () => {
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(2_000);
    tocar("Seguir");
    elegirSerie(1);
    await escribir(RPE, "9");
    await avanzar(3_000);
    expect(cartel()).toBeNull();
    await abrirApp(RUTAS.banca);
    elegirSerie(1);
    await escribir(RPE, "8");
    await avanzar(3_000);
    expect(cartel()).toBeNull();
  });

  it("una serie que se envió en diferido no lo muestra", async () => {
    servidor.congelarLecturas();
    servidor.conexion = false;
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(1_500);
    elegirSerie(1);
    servidor.conexion = true;
    await avanzar(40_000);
    expect(servidor.series[0].hecha).toBe(1);
    enfocar(RPE); // pasar por un campo sin cambiar nada vuelve a contar para avanzar
    soltar();
    await avanzar(4_000);
    expect(cartel()).toBeNull();
  });

  it("sin conexión no demora el paso a la que sigue", async () => {
    servidor.conexion = false;
    servidor.congelarLecturas();
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(1_500);
    expect(serieElegida()).toBe(2);
  });

  it("si el server tarda, lo espera un momento y después sigue igual", async () => {
    servidor.respuestas.set(1, "cuelga");
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(2_000);
    expect(serieElegida()).toBe(1);
    await avanzar(2_500);
    expect(serieElegida()).toBe(2);
  });

  it("una serie que no lo supera no avisa nada", async () => {
    servidor.mejorE1rm = 123.5;
    await abrirApp(RUTAS.banca);
    await completar();
    await avanzar(1_500);
    expect(cartel()).toBeNull();
    expect(serieElegida()).toBe(2);
  });
});

describe("la carga", () => {
  const pedir = (peso: number | null) => {
    for (const s of servidor.series) s.target_peso = peso;
  };

  it.each([
    ["barra recta", { implemento: "barra", barra_kg: 20 }, "105"],
    ["barra W", { implemento: "barra", barra_kg: null }, "101,25"],
    ["mancuerna", { implemento: "mancuerna", barra_kg: null }, "101"],
    ["polea", { implemento: "polea", barra_kg: null }, "101,25"],
    ["nombre libre", { implemento: null, barra_kg: null }, "101,25"],
  ])("%s: + sube lo mínimo que se puede", async (_, pide, esperado) => {
    servidor.pide = pide;
    await abrirApp(RUTAS.banca);
    tocar("Subir peso, kg");
    expect(campo(PESO).value).toBe(esperado);
  });

  it("en barra recta dice los discos por lado; si el peso no se arma, solo el peso", async () => {
    pedir(145);
    await abrirApp(RUTAS.banca);
    expect(screen.getByText("20 + 20 + 20 + 2,5 por lado")).toBeTruthy();
    await escribir(PESO, "142,5");
    expect(screen.queryByText(/por lado/)).toBeNull();
    expect(campo(PESO).value).toBe("142,5");
  });

  it("sin el peso de la barra no hay discos", async () => {
    servidor.pide = { barra_kg: null };
    await abrirApp(RUTAS.banca);
    expect(screen.queryByText(/por lado|Barra sola/)).toBeNull();
  });

  it("con el peso del cuerpo, sin lastre pedido arranca en 0", async () => {
    servidor.pide = { implemento: "peso_corporal", barra_kg: null };
    pedir(null);
    await abrirApp(RUTAS.banca);
    expect(campo("Lastre, kg").value).toBe("0");
    await escribir(REPS, "8");
    expect(enServidor(1)).toEqual({ real_peso: 0, real_reps: 8, real_rpe: null });
  });
});

describe("la última vez", () => {
  const serie = (day_id: number, peso_kg: number) => ({ day_id, peso_kg, reps: 5, rpe: 8 });
  const bloque = () => screen.queryByText(/La última vez/)?.parentElement?.textContent;

  it("muestra la sesión anterior, sin contar el día que se está mirando ni los de después", async () => {
    servidor.sesiones = [
      { fecha: "2026-12-15", series: [serie(8, 90)] },
      { fecha: "2026-12-22", series: [serie(9, 95), serie(9, 92.5)] },
      { fecha: "2026-12-29", series: [serie(2, 100)] },
      { fecha: "2027-01-05", series: [serie(10, 105)] },
    ];
    await abrirApp(RUTAS.banca);
    expect(bloque()).toBe("La última vez, hace 7 días95 × 5 @892,5 × 5 @8");
  });

  it("no aparece si no hay historial", async () => {
    servidor.sesiones = [{ fecha: "2026-12-29", series: [serie(2, 100)] }];
    await abrirApp(RUTAS.banca);
    expect(bloque()).toBeUndefined();
  });

  it("no aparece en un ejercicio de nombre libre", async () => {
    servidor.sesiones = [{ fecha: "2026-12-22", series: [serie(9, 95)] }];
    servidor.pide = { exercise_id: null };
    await abrirApp(RUTAS.banca);
    expect(bloque()).toBeUndefined();
  });
});

describe("la tabla y borrar", () => {
  it("cada serie dice su e1RM, si es de confianza baja o por qué no tiene", async () => {
    const real = (n: number, v: object) => Object.assign(servidor.series[n], { hecha: 1, real_peso: 100 }, v);
    real(0, { real_reps: 5, real_rpe: 8, e1rm: 123.5, e1rm_confianza: "alta" });
    real(1, { real_reps: 3, real_rpe: 6, e1rm: 119.5, e1rm_confianza: "baja" });
    real(2, { real_reps: 9, real_rpe: 7 });
    await abrirApp(RUTAS.banca);
    expect([1, 2, 3].map((n) => enTabla(n)[2])).toEqual(["123,5", "119,5 baja", "> 10 reps"]);
    elegirSerie(2);
    expect(screen.getByText(/Confianza baja/)).toBeTruthy();
    elegirSerie(3);
    expect(screen.getByText(/serían 12 reps al fallo y la tabla llega a 10/)).toBeTruthy();
  });

  it("borrar deja la serie sin hacer y se puede volver a cargar", async () => {
    Object.assign(servidor.series[1], { real_peso: 95, real_reps: 5, real_rpe: 8, hecha: 1 });
    await abrirApp(RUTAS.banca);
    elegirSerie(2);
    tocar("Borrar serie");
    await avanzar(50);
    expect(enServidor(2)).toEqual({ real_peso: null, real_reps: null, real_rpe: null });
    expect(enTabla(2)[1]).toBe("Sin hacer");
    expect(campo(REPS).value).toBe("");
    await escribir(REPS, "3");
    await escribir(RPE, "9");
    await avanzar(1_500);
    expect(serieElegida()).toBe(3);
  });
});
