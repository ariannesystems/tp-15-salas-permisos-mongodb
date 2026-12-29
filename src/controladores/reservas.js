const { URLSearchParams } = require("node:url");
const { leerCriterios } = require("../servicios/criterios-reservas");
const { esFechaValida } = require("../servicios/validar-fecha");
function crearControladorReservas(servicio) {
  const SALAS = ["Sala Norte", "Sala Sur", "Sala Multimedia"];
  const TURNOS = ["Mañana", "Tarde", "Noche"];
  const ESTADOS = ["pendiente", "confirmada"];

  async function mostrarAutor(req, res) {
    const autor = await servicio.obtenerAutor(
      req.params.id,
      req.session.usuario.id,
    );
    res.render("reservas/autor", { titulo: "Cuenta creadora", autor });
  }
  async function autorApi(req, res) {
    const autor = await servicio.obtenerAutor(
      req.params.id,
      req.session.usuario.id,
    );
    res.json({ autor });
  }

  async function listar(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);

    function enlacePagina(pagina) {
      const parametros = new URLSearchParams({
        q: criterios.q,
        sala: criterios.sala,
        orden: criterios.orden,
        limite: String(criterios.limite),
        pagina: String(pagina),
      });
      return `/reservas?${parametros.toString()}`;
    }
    res.render("reservas/lista", {
      titulo: "Reservas",
      reservas: resultado.datos,
      criterios,
      resultado,
      enlacePagina,
    });
  }
  async function consultarApi(req, res) {
    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);
    res.json(resultado);
  }

  function mostrarFormulario(req, res) {
    res.render("reservas/nueva", {
      titulo: "Nueva Reservas",
      error: null,
      valores: {},
    });
  }

  async function mostrarDetalle(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe una reserva con ese identificador.",
      });
    }
    res.render("reservas/detalle", { titulo: reserva.estudiante, reserva });
  }

  async function crear(req, res) {
    await servicio.crear(req.reservaValidada, req.session.usuario.id);
    res.redirect("/reservas");
  }

  async function mostrarEdicion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "No existe la reserva que querés editar.",
      });
    }
    res.render("reservas/editar", {
      titulo: "Editar reserva",
      error: null,
      id: reserva.id,
      valores: { ...reserva, email: documento.email },
    });
  }

  async function guardarEdicion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    const valores = {
      estudiante: typeof datos.estudiante === "string" ? datos.estudiante : "",
      email: typeof datos.email === "string" ? datos.email : "",
      sala: typeof datos.sala === "string" ? datos.sala : "",
      fecha: typeof datos.fecha === "string" ? datos.fecha : "",
      turno: typeof datos.turno === "string" ? datos.turno : "",
      personas: typeof datos.personas === "string" ? datos.personas : "",
      estado: typeof datos.estado === "string" ? datos.estado : "",
    };
    const permitidos = [
      "estudiante",
      "email",
      "sala",
      "fecha",
      "turno",
      "personas",
      "estado",
    ];

    let hayCamposExtra = false;
    for (const campo of Object.keys(datos)) {
      if (!permitidos.includes(campo)) hayCamposExtra = true;
    }
    const personas =
      valores.personas.trim() === "" ? NaN : Number(valores.personas);

    if (
      hayCamposExtra ||
      !valores.estudiante.trim() ||
      !valores.email.trim().includes("@") ||
      !SALAS.includes(valores.sala) ||
      //!valores.fecha.trim() ||
      !esFechaValida(valores.fecha) ||
      !TURNOS.includes(valores.turno) ||
      !Number.isInteger(personas) ||
      personas < 1 ||
      personas > 6 ||
      !ESTADOS.includes(valores.estado)
    ) {
      return res.status(400).render("reservas/editar", {
        titulo: "Editar reserva",
        error:
          "Completá todos los campos, con un email válido y entre 1 y 6 personas.",
        id: reserva.id,
        valores,
      });
    }

    res.locals.formularioEdicion = { id: reserva.id, valores };
    const reemplazo = {
      estudiante: valores.estudiante.trim(),
      email: valores.email.trim(),
      sala: valores.sala.trim(),
      fecha: valores.fecha.trim(),
      turno: valores.turno.trim(),
      personas,
      estado: valores.estado.trim(),
    };

    const actualizado = await servicio.reemplazar(
      reserva.id,
      reemplazo,
      req.session.usuario.id,
    );
    if (!actualizado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Reserva no encontrada",
        mensaje: "La reserva ya no existe. No se guardaron cambios.",
      });
    }
    res.redirect(303, `/reservas/${actualizado.id}`);
  }

  async function mostrarCambioParcial(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.render("reservas/estado", {
      titulo: "Cambiar estado",
      error: null,
      id: reserva.id,
      valores: { estado: String(reserva.estado) },
    });
  }

  async function guardarCambioParcial(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    const valores = {
      estado: typeof datos.estado === "string" ? datos.estado : "",
    };
    const campoValido = ESTADOS.includes(valores.estado);

    if (Object.keys(datos).length !== 1 || !campoValido) {
      return res.status(400).render("reservas/estado", {
        titulo: "Cambiar estado",
        error: "Enviá únicamente estado con una de las opciones indicadas.",
        id: reserva.id,
        valores,
      });
    }
    res.locals.formularioParcial = { id: reserva.id, valores };
    const cambios = { estado: valores.estado };
    const actualizado = await servicio.actualizar(
      reserva.id,
      cambios,
      req.session.usuario.id,
    );
    if (!actualizado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.redirect(303, `/reservas/${actualizado.id}`);
  }

  async function mostrarEliminacion(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.render("reservas/eliminar", {
      titulo: "Confirmar eliminación",
      error: null,
      reserva,
    });
  }

  async function eliminarWeb(req, res) {
    await servicio.comprobarPropiedad(req.params.id, req.session.usuario.id);
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    const datos = req.body ?? {};
    if (Object.keys(datos).length !== 1 || datos.confirmar !== "si") {
      return res.status(400).render("reservas/eliminar", {
        titulo: "Confirmar eliminación",
        error: "La eliminación requiere confirmar desde este formulario.",
        reserva,
      });
    }
    const eliminado = await servicio.eliminar(
      reserva.id,
      req.session.usuario.id,
    );
    if (!eliminado) {
      return res.status(404).render("no-encontrado", {
        titulo: "Recurso no encontrado",
        mensaje: "No existe el registro solicitado. No se guardaron cambios.",
      });
    }
    res.redirect(303, "/reservas");
  }

  async function listarApi(req, res) {
    const permitidos = ["q", "sala", "orden", "limite", "pagina"];
    for (const campo of Object.keys(req.query)) {
      if (!permitidos.includes(campo)) {
        return res.status(400).json({ error: "Parámetro no permitido." });
      }
    }

    const { q, sala, orden, limite, pagina } = req.query;

    if (q !== undefined && typeof q !== "string") {
      return res
        .status(400)
        .json({ error: "El texto de búsqueda no es válido." });
    }
    //const sala = req.query.sala;
    if (sala !== undefined) {
      if (typeof sala !== "string" || sala.trim() === "") {
        return res
          .status(400)
          .json({ error: "El texto de sala debe tener contenido." });
      }
    }
    /*let orden = "estudiante";
    if (req.query.orden !== undefined) {
      orden = req.query.orden;
      if (
        orden !== "estudiante" &&
        orden !== "personas-asc" &&
        orden !== "personas-desc"
      ) {
        return res.status(400).json({ error: "Orden no permitido." });
      }
    }*/

    if (orden !== undefined) {
      if (
        orden !== "estudiante" &&
        orden !== "personas-asc" &&
        orden !== "personas-desc"
      ) {
        return res.status(400).json({ error: "Orden no permitido." });
      }
    }

    for (const [nombre, valor] of [
      ["limite", limite],
      ["pagina", pagina],
    ]) {
      if (valor !== undefined && !/^[1-9]\d*$/.test(String(valor))) {
        return res.status(400).json({
          error: `El valor de ${nombre} debe ser un entero positivo.`,
        });
      }
    }

    const criterios = leerCriterios(req.query);
    const resultado = await servicio.buscar(criterios);
    res.json(resultado);

    //const resultado = await servicio.consultar(sala, orden);
    //res.json(resultado);
  }

  async function obtenerApi(req, res) {
    const reserva = await servicio.obtenerPorId(req.params.id);
    if (!reserva) {
      return res.status(404).json({ error: "Reserva no encontrada." });
    }
    res.json(reserva);
  }

  async function crearApi(req, res) {
    const reserva = await servicio.crear(
      req.reservaValidada,
      req.session.usuario.id,
    );
    res.location(`/api/reservas/${reserva.id}`).status(201).json(reserva);
  }

  async function eliminarApi(req, res) {
    const eliminado = await servicio.eliminar(
      req.params.id,
      req.session.usuario.id,
    );
    if (!eliminado) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.status(204).end();
  }

  async function reemplazarApi(req, res) {
    const reserva = await servicio.reemplazar(
      req.params.id,
      req.cambiosValidos,
      req.session.usuario.id,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.json(reserva);
  }

  async function actualizarApi(req, res) {
    const reserva = await servicio.actualizar(
      req.params.id,
      req.cambiosValidos,
      req.session.usuario.id,
    );
    if (!reserva) {
      return res.status(404).json({ error: "Recurso no encontrado." });
    }
    res.json(reserva);
  }

  return {
    mostrarAutor,
    autorApi,
    listar,
    consultarApi,
    mostrarFormulario,
    mostrarDetalle,
    crear,
    mostrarEdicion,
    guardarEdicion,
    mostrarCambioParcial,
    guardarCambioParcial,
    mostrarEliminacion,
    eliminarWeb,
    listarApi,
    obtenerApi,
    crearApi,
    eliminarApi,
    reemplazarApi,
    actualizarApi,
  };
}
module.exports = { crearControladorReservas };
