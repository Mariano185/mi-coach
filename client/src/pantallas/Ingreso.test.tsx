// Ingreso: entrar con la contraseña, qué pasa cuando no se puede y volver a donde se estaba.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { abrirApp, avanzar, campo, teclear, tocar } from "../test/app";
import { crearServidor, RUTAS, type Servidor } from "../test/servidor";

let servidor: Servidor;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-29T18:00:00-03:00"));
  servidor = crearServidor();
  servidor.sesion.authenticated = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const aca = () => location.pathname + location.search;
async function entrar(clave: string) {
  teclear("Contraseña", clave);
  tocar("Entrar");
  await avanzar(500);
}

describe("el ingreso", () => {
  it("con la contraseña correcta entra a Hoy", async () => {
    await abrirApp("/login");
    expect((screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement).disabled).toBe(true);
    await entrar("correcta");
    expect(aca()).toBe("/hoy");
  });

  it("con la sesión vencida pide la contraseña y vuelve a la pantalla de origen", async () => {
    await abrirApp(`${RUTAS.banca}?serie=2`);
    expect(location.pathname).toBe("/login");
    await entrar("correcta");
    expect(aca()).toBe(`${RUTAS.banca}?serie=2`);
  });

  it("vuelve también a una dirección de la versión anterior, y nunca afuera de la app", async () => {
    await abrirApp("/login?next=%2Fweight");
    await entrar("correcta");
    expect(aca()).toBe("/cuerpo");

    servidor.sesion.authenticated = false;
    await abrirApp("/login?next=%2F%2Fotro.sitio");
    await entrar("correcta");
    expect(aca()).toBe("/hoy");
  });

  it("con la incorrecta lo dice, no entra y deja probar de nuevo", async () => {
    await abrirApp("/login");
    await entrar("otra");
    expect(screen.getByRole("alert").textContent).toBe("La contraseña no es correcta.");
    expect(campo("Contraseña").getAttribute("aria-invalid")).toBe("true");
    expect(aca()).toBe("/login");
    await entrar("correcta");
    expect(aca()).toBe("/hoy");
  });

  it("sin conexión lo dice y conserva lo escrito", async () => {
    await abrirApp("/login");
    servidor.conexion = false;
    await entrar("correcta");
    expect(screen.getByRole("alert").textContent).toContain("No hay conexión");
    expect(campo("Contraseña").value).toBe("correcta");
  });

  it("si el server no tiene contraseña explica cómo ponerla en vez de pedirla", async () => {
    servidor.sesion.password_configured = false;
    await abrirApp("/login");
    expect(document.body.textContent).toContain("AUTH_PASSWORD");
    expect(screen.queryByLabelText("Contraseña")).toBeNull();
  });

  it("con la sesión abierta no pide nada", async () => {
    servidor.sesion.authenticated = true;
    await abrirApp("/login?next=%2Fcuerpo");
    expect(aca()).toBe("/cuerpo");
  });
});
