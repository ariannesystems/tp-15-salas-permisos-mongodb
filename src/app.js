const helmet = require("helmet");
const { protegerFormularios } = require("./middleware/csrf");
const express = require("express");
const expressLayouts = require("express-ejs-layouts");
const morgan = require("morgan");
const path = require("node:path");
const {
  crearIdentificadorSolicitud,
  medirDuracion,
} = require("./middleware/solicitudes");
const { crearManejadorErrores } = require("./middleware/errores");
const { crearControladorReservas } = require("./controladores/reservas");
const { crearRouterReservas } = require("./rutas/reservas");
const { crearRouterReservasApi } = require("./rutas/reservas-api");
const { crearRouterAuth, crearRouterAuthApi } = require("./rutas/auth");
const { crearSesion, compartirUsuario } = require("./config/sesion");

function crearApp({ servicioReservas, formatoRegistro }) {
  const app = express();
  app.locals.usuario = null;
  app.locals.csrfToken = "";
  const controlador = crearControladorReservas(servicioReservas);
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "..", "views"));
  app.set("layout", "layouts/main");
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests":
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
      strictTransportSecurity: process.env.NODE_ENV === "production",
    }),
  );
  app.use(morgan(formatoRegistro));
  app.use(crearIdentificadorSolicitud());
  app.use(medirDuracion);
  app.use(expressLayouts);
  app.use(express.static(path.join(__dirname, "..", "public")));
  app.use(express.urlencoded({ extended: false }));
  app.use(express.json());

  //configuracion y creaar sesion de usuario
  app.use(crearSesion());
  app.use(compartirUsuario);
  app.use(protegerFormularios);

  //Rutas de autenticacion de usuarios
  app.use("/auth", crearRouterAuth());
  app.use("/api/auth", crearRouterAuthApi());

  app.get("/", (req, res) => {
    res.render("inicio", { titulo: "Reservas de salas de estudio" });
  });

  app.get("/estado", controlador.listarApi);
  app.use("/api/reservas", crearRouterReservasApi(controlador));
  app.get("/api/reservas", controlador.listarApi);
  app.use("/reservas", crearRouterReservas(controlador));
  app.use((req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "Ruta no encontrada." });
    }
    res.status(404).render("no-encontrado", {
      titulo: "Página no encontrada",
      mensaje: "La dirección solicitada no existe.",
    });
  });
  app.use(
    crearManejadorErrores({
      vistaFormulario: "reservas/nueva",
      tituloFormulario: "Nueva Reserva",
    }),
  );
  return app;
}
module.exports = { crearApp };
