// Lo que jsdom no trae y la app usa al montar.
import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

window.matchMedia = (media: string) =>
  ({ media, matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;
window.scrollTo = () => {};
// React avisa si una actualización queda fuera de act(): los tests avanzan el reloj adentro.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

// jsdom no tiene <dialog> modal.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};
