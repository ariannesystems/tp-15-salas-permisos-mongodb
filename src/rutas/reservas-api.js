const { exigirSesion } = require("../middleware/autenticacion");
const express = require("express");
const { validarReservas } = require("../middleware/reservas");
const {
  validarReemplazoReserva,
  validarActualizacionReserva,
} = require("../middleware/cambios-reservas");

function crearRouterReservasApi(controlador) {
  const router = express.Router();

  router.get("/:id/autor", exigirSesion, controlador.autorApi);
  router.get("/", controlador.listarApi);
  router.get("/consulta", controlador.consultarApi);
  router.get("/:id", controlador.obtenerApi);
  router.post("/", exigirSesion, validarReservas, controlador.crearApi);
  router.delete("/:id", exigirSesion, controlador.eliminarApi);
  router.put(
    "/:id",
    exigirSesion,
    validarReservas,
    validarReemplazoReserva,
    controlador.reemplazarApi,
  );
  router.patch(
    "/:id",
    exigirSesion,
    validarActualizacionReserva,
    controlador.actualizarApi,
  );

  return router;
}
module.exports = { crearRouterReservasApi };
