const mongoose = require("mongoose");
const { Reserva } = require("../modelos/reservas");

function representarReserva(documento) {
  return {
    id: documento._id.toString(),
    propietario: documento.propietario?.toString() ?? null,
    estudiante: documento.estudiante,
    email: documento.email,
    sala: documento.sala,
    fecha: documento.fecha,
    turno: documento.turno,
    personas: documento.personas,
    estado: documento.estado,
  };
}

function escaparTexto(texto) {
  const especiales = "\\^$.*+?()[]{}|";
  let literal = "";
  for (const caracter of texto) {
    if (especiales.includes(caracter)) literal += "\\";
    literal += caracter;
  }
  return literal;
}

function comprobarId(id) {
  if (!mongoose.isObjectIdOrHexString(id)) {
    const error = new Error("Identificador inválido");
    error.codigo = "ID_INVALIDO";
    throw error;
  }
}

function crearServicioReservasMongo() {
  async function comprobarPropiedad(id, usuarioId) {
    comprobarId(id);
    if (!mongoose.isObjectIdOrHexString(usuarioId)) {
      const error = new Error("Iniciá sesión para continuar.");
      error.estadoPermiso = 401;
      throw error;
    }
    const documento = await Reserva.findById(id).lean();
    if (!documento) {
      const error = new Error("El registro no existe.");
      error.estadoPermiso = 404;
      throw error;
    }
    if (documento.propietario?.toString() !== usuarioId) {
      const error = new Error(
        "Solo la cuenta creadora puede realizar esta acción.",
      );
      error.estadoPermiso = 403;
      throw error;
    }
    return documento;
  }

  async function obtenerAutor(id, usuarioId) {
    await comprobarPropiedad(id, usuarioId);
    const documento = await Reserva.findOne({
      _id: id,
      propietario: usuarioId,
    })
      .populate("propietario", "email")
      .lean();
    if (!documento?.propietario) return null;
    return {
      id: documento.propietario._id.toString(),
      email: documento.propietario.email,
    };
  }

  async function listar() {
    const documentos = await Reserva.find({}).lean();
    return documentos.map(representarReserva);
  }

  async function obtenerPorId(id) {
    comprobarId(id);
    const documento = await Reserva.findById(id).lean();
    return documento ? representarReserva(documento) : null;
  }

  async function crear(datos, usuarioId) {
    comprobarId(usuarioId);
    const documento = await Reserva.create({
      propietario: usuarioId,
      estudiante: datos.estudiante,
      email: datos.email,
      sala: datos.sala,
      fecha: datos.fecha,
      turno: datos.turno,
      personas: datos.personas,
    });

    return representarReserva(documento);
  }

  async function reemplazar(id, datos, usuarioId) {
    await comprobarPropiedad(id, usuarioId);
    const reemplazo = {
      propietario: usuarioId,
      estudiante: datos.estudiante,
      email: datos.email,
      sala: datos.sala,
      fecha: datos.fecha,
      turno: datos.turno,
      personas: datos.personas,
      estado: datos.estado,
    };
    const documento = await Reserva.findOneAndReplace(
      { _id: id, propietario: usuarioId },
      reemplazo,
      {
        runValidators: true,
        returnDocument: "after",
        upsert: false,
      },
    );
    return documento ? representarReserva(documento) : null;
  }

  async function actualizar(id, datos, usuarioId) {
    await comprobarPropiedad(id, usuarioId);
    const cambios = {};
    for (const campo of ["personas", "estado"]) {
      if (Object.hasOwn(datos, campo)) cambios[campo] = datos[campo];
    }

    if (Object.keys(cambios).length === 0) {
      const error = new Error("Actualización vacía");
      error.codigo = "ENTRADA_INVALIDA";
      throw error;
    }

    const documento = await Reserva.findOneAndUpdate(
      { _id: id, propietario: usuarioId },
      { $set: cambios },
      { runValidators: true, returnDocument: "after", upsert: false },
    );
    return documento ? representarReserva(documento) : null;
  }

  async function eliminar(id, usuarioId) {
    await comprobarPropiedad(id, usuarioId);
    const resultado = await Reserva.deleteOne({
      _id: id,
      propietario: usuarioId,
    });
    return resultado.deletedCount === 1;
  }

  async function buscar(criterios) {
    const filtro = {};
    if (criterios.q !== "") {
      filtro.estudiante = { $regex: escaparTexto(criterios.q), $options: "i" };
    }
    if (criterios.sala !== "") {
      filtro.sala = criterios.sala;
    }
    let ordenMongo = { estudiante: 1, _id: 1 };
    if (criterios.orden === "personas-asc") {
      ordenMongo = { personas: 1, _id: 1 };
    }
    if (criterios.orden === "personas-desc") {
      ordenMongo = { personas: -1, _id: 1 };
    }
    const total = await Reserva.countDocuments(filtro);
    const salto = (criterios.pagina - 1) * criterios.limite;
    const documentos = await Reserva.find(filtro)
      .sort(ordenMongo)
      .skip(salto)
      .limit(criterios.limite)
      .lean();
    return {
      datos: documentos.map(representarReserva),
      pagina: criterios.pagina,
      limite: criterios.limite,
      total,
      paginas: Math.ceil(total / criterios.limite),
    };
  }

  async function consultar(sala, orden = "estudiante", pagina = 1, limite = 2) {
    const filtro = {};
    if (sala !== undefined) {
      filtro.sala = sala.trim();
    }
    let ordenMongo = { estudiante: 1, _id: 1 };
    if (orden === "personas-asc") {
      ordenMongo = { personas: 1, _id: 1 };
    }
    if (orden === "personas-desc") {
      ordenMongo = { personas: -1, _id: 1 };
    }
    const documentos = await Reserva.find(filtro).sort(ordenMongo).lean();
    return documentos.map(representarReserva);
  }

  return {
    comprobarPropiedad,
    obtenerAutor,
    listar,
    obtenerPorId,
    crear,
    reemplazar,
    actualizar,
    eliminar,
    consultar,
    buscar,
  };
}

module.exports = { crearServicioReservasMongo };
