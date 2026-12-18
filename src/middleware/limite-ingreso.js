const { rateLimit } = require("express-rate-limit");

// Una misma instancia para el ingreso web y el ingreso de la API.
const limitarIngreso = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler(req, res) {
    const mensaje =
      "Demasiados intentos de ingreso. Esperá 15 minutos antes de volver a probar.";
    if (req.originalUrl.startsWith("/api/")) {
      return res.status(429).json({ error: mensaje });
    }
    return res.status(429).render("no-encontrado", {
      titulo: "Esperá antes de ingresar",
      mensaje,
    });
  },
});

module.exports = { limitarIngreso };
