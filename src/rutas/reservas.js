const { exigirSesion } = require("../middleware/autenticacion");
const express = require("express");
const {
  prepararAreaReservas,
  validarReservas,
} = require("../middleware/reservas");

function crearRouterReservas(controladorReservas) {
  const router = express.Router();

  router.get("/:id/autor", exigirSesion, controladorReservas.mostrarAutor);
  router.use(prepararAreaReservas);
  router.get("/", controladorReservas.listar);
  router.get("/nueva", exigirSesion, controladorReservas.mostrarFormulario);
  router.get("/:id/editar", exigirSesion, controladorReservas.mostrarEdicion);
  router.post("/:id/editar", exigirSesion, controladorReservas.guardarEdicion);
  router.get("/:id", controladorReservas.mostrarDetalle);
  router.post("/", exigirSesion, validarReservas, controladorReservas.crear);
  router.get(
    "/:id/estado",
    exigirSesion,
    controladorReservas.mostrarCambioParcial,
  );
  router.post(
    "/:id/estado",
    exigirSesion,
    controladorReservas.guardarCambioParcial,
  );
  router.get(
    "/:id/eliminar",
    exigirSesion,
    controladorReservas.mostrarEliminacion,
  );
  router.post("/:id/eliminar", exigirSesion, controladorReservas.eliminarWeb);

  return router;
}
module.exports = { crearRouterReservas };
