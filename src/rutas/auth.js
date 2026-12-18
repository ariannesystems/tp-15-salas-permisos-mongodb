const { limitarIngreso } = require("../middleware/limite-ingreso");
const express = require("express");
const auth = require("../controladores/auth");

function crearRouterAuth() {
  const router = express.Router();
  router.get("/registro", auth.mostrarRegistro);
  router.get("/login", auth.mostrarLogin);
  router.post("/registro", auth.registrar);
  router.post("/login", limitarIngreso, auth.ingresar);
  router.post("/salir", auth.salir);
  router.use(auth.manejarErrorAuth);
  return router;
}

function crearRouterAuthApi() {
  const router = express.Router();
  router.get("/csrf", (req, res) =>
    res.json({ csrfToken: req.session.csrfToken }),
  );
  router.get("/sesion", auth.verSesion);
  router.post("/registro", auth.registrar);
  router.post("/login", limitarIngreso, auth.ingresar);
  router.post("/salir", auth.salir);
  router.use(auth.manejarErrorAuth);
  return router;
}

module.exports = { crearRouterAuth, crearRouterAuthApi };
