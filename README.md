# Reservas de salas – Permisos, relaciones y formularios protegidos (Trabajo Practico 15)

Continuación del proyecto de **Reservas de salas** de la unidad 14. No se cambió la entidad ni se creó otro CRUD: se agregó **propiedad de los registros**, **protección CSRF**, **límite de intentos de login** y **cabeceras de seguridad (Helmet)**, tanto en la API como en la aplicación web.

---

---

## 1. Tecnologías

- Node.js `>= 22.13.0` (CommonJS)
- Express 5 + EJS + express-ejs-layouts
- MongoDB Atlas (Free) con Mongoose
- `express-session` + `connect-mongo` (sesiones guardadas en MongoDB)
- `bcryptjs` (hash de contraseñas)
- `helmet` (cabeceras de seguridad)
- `express-rate-limit` (límite de intentos de login)
- `morgan` (registro de solicitudes)

---

## 2. Instalación

```bash
git clone https://github.com/ariannesystems/tp-15-salas-permisos-mongodb.git
cd tp-15-salas-permisos-mongodb
npm install
```

Después copiá el archivo de ejemplo y completalo con tus valores privados:

```bash
cp .env.example .env
```

> `node_modules` y `.env` **no** se suben al repositorio.

---

## 3. Base de datos usada

- Servicio: **MongoDB Atlas Free**
- Base de datos de este trabajo: **`reservas_salas_u15`**
- Se conservó la solución de conexión y DNS que ya funcionaba en la unidad 14 (no se modificó `src/config/base-datos.js`).
- No se borró ninguna base anterior: esta práctica trabaja sobre una base nueva.

---

## 4. Variables de entorno

Los nombres están en `.env.example`; los valores reales van solo en el `.env` privado.

| Variable         | Descripción                                                                                   | Ejemplo en `.env.example`                                                         |
| ---------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `PORT`           | Puerto del servidor                                                                           | `3000`                                                                            |
| `NODE_ENV`       | Entorno (`development` o `production`). Controla HSTS y `upgrade-insecure-requests` en Helmet | `development`                                                                     |
| `MONGODB_URI`    | URI de conexión a Atlas, terminando en la base `reservas_salas_u15`                           | `mongodb+srv://USUARIO:CLAVE@HOST/reservas_salas_u15?retryWrites=true&w=majority` |
| `SESSION_SECRET` | Secreto para firmar la cookie de sesión                                                       | _(vacío)_                                                                         |

Para generar un secreto nuevo:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

---

## 5. Ejecución local

```bash
npm run start:local   # arranca leyendo .env
npm run check         # formato (prettier) + lint (eslint)
npm run format        # aplica el formato
```

La aplicación queda en `http://localhost:3000`.

> Usar siempre `localhost`, sin alternar con `127.0.0.1`: son orígenes distintos y las cookies no se comparten.

**Datos de prueba (ficticios):** registrar dos cuentas desde `/auth/registro` y crear al menos **cuatro reservas, dos por cuenta**, más una reserva descartable para cada prueba de eliminación.

| Cuenta   | Email               | Contraseña (ficticia) |
| -------- | ------------------- | --------------------- |
| Cuenta 1 | `ana@example.com`   | Aula-15-clave-demo    |
| Cuenta 2 | `bruno@example.com` | Aula-15-clave-demo    |

---

## 6. Regla de propiedad

Cada reserva guarda una **referencia obligatoria** a la cuenta que la creó en el campo `propietario` (`ObjectId` con `ref: "Usuario"`, `required: true`, `immutable: true`).

| Persona              | Consultar | Crear                        | Modificar / eliminar una reserva ajena | Modificar / eliminar una reserva propia |
| -------------------- | --------- | ---------------------------- | -------------------------------------- | --------------------------------------- |
| Visitante sin sesión | Sí        | No (401 / redirige al login) | No                                     | No                                      |
| Cuenta con sesión    | Sí        | Sí, queda a su nombre        | No (403)                               | Sí                                      |

**Cómo se aplica:**

- **El dueño sale de la sesión.** Al crear, el servidor usa `req.session.usuario.id`. Si el cliente envía un campo `propietario`, se ignora: nunca se confía en un dato elegido por el cliente.
- **La decisión se toma en el servicio común** (`comprobarPropiedad(id, usuarioId)`), que usan la web y la API. Así ambas interfaces aplican exactamente la misma regla.
- **La base también filtra la escritura.** Los filtros de `reemplazar`, `actualizar` y `eliminar` incluyen `{ _id: id, propietario: usuarioId }`.
- **PUT conserva el propietario** (se vuelve a colocar dentro del documento de reemplazo).
- **PATCH no puede tocar el propietario:** solo admite los campos editables definidos en el servicio.
- **La web protege los GET de formularios** (editar, cambiar, eliminar) **y los POST equivalentes**, no solo el botón. Una URL escrita a mano por otra cuenta devuelve 403.
- **La vista solo representa la regla:** las acciones aparecen únicamente si `usuario && usuario.id === reserva.propietario`.

**Códigos de estado:**

| Situación                                          | API   | Web                  |
| -------------------------------------------------- | ----- | -------------------- |
| Sin sesión                                         | `401` | Redirección al login |
| Sesión válida pero reserva ajena                   | `403` | Página 403           |
| Entrada inválida (ID mal escrito, datos inválidos) | `400` | Página/mensaje 400   |
| Reserva inexistente                                | `404` | Página 404           |
| Token CSRF ausente o inválido                      | `403` | Página 403           |
| Sexto fallo de login en la ventana                 | `429` | Página 429           |

> Se mantuvieron las validaciones que ya tenía el proyecto (fechas, cantidades y estados).

---

## 7. Qué es `populate` y cómo se usa acá

En lugar de copiar los datos de la cuenta dentro de cada reserva, la reserva guarda solo una **referencia** (el ID del usuario en `propietario`). La cuenta existe una única vez en la colección `usuarios`.

`populate` le pide a Mongoose que, al **leer**, siga esa referencia y traiga datos del documento relacionado:

```js
Reserva.findOne({ _id: id, propietario: usuarioId })
  .populate("propietario", "email")
  .lean();
```

- El primer argumento (`"propietario"`) indica **qué vínculo seguir**.
- El segundo (`"email"`) indica **qué campo de la cuenta pedir**. Solo se trae el email (y el `_id`); el hash de la contraseña **nunca** se solicita.
- El documento guardado en MongoDB **no cambia**: sigue teniendo solo el ID. `populate` solo arma el resultado de esa lectura.

**Lectura privada de la cuenta creadora** (solo para el propietario, con sesión):

| Interfaz | Ruta                          | Respuesta                                                |
| -------- | ----------------------------- | -------------------------------------------------------- |
| API      | `GET /api/reservas/:id/autor` | `200` con `{ "autor": { "id": "...", "email": "..." } }` |
| Web      | `GET /reservas/:id/autor`     | Página EJS "Cuenta creadora"                             |

- Otra cuenta recibe `403`; un visitante sin sesión recibe `401` (o redirección al login en la web).
- Si la cuenta relacionada ya no existe, el servicio devuelve `null` y la página muestra un mensaje de ausencia comprensible, sin error de plantilla.
- **El listado público de reservas no muestra email ni hash:** solo incluye el ID del propietario.

---

## 8. Secuencia de cookies y token CSRF

Son dos cosas **distintas** que trabajan juntas:

|                | Cookie de sesión                                    | Token CSRF                                                                  |
| -------------- | --------------------------------------------------- | --------------------------------------------------------------------------- |
| Qué es         | Identificador de la sesión (`HttpOnly`, `SameSite`) | Texto aleatorio de 64 caracteres hexadecimales                              |
| Quién lo envía | El navegador / Postman automáticamente              | El formulario (campo oculto `_csrf`) o el header `X-CSRF-Token`             |
| Para qué sirve | Saber **quién** envía la solicitud                  | Comprobar que el envío **nació de una página nuestra** y de **esta** sesión |

**Funcionamiento:**

1. El middleware crea el token (`randomBytes(32)`), lo guarda en `req.session.csrfToken` y lo expone a las vistas como `res.locals.csrfToken`.
2. Cada formulario POST web incluye `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`.
3. En cada escritura (POST, PUT, PATCH, DELETE) el servidor compara el token recibido con el de la sesión usando `timingSafeEqual`. Si falta, tiene mal formato o no coincide: **403 antes de tocar el registro**.
4. Si es válido, en web se **quita `_csrf` del cuerpo** para que los validadores del recurso solo reciban sus propios campos.
5. Recién después se ejecutan los controles de sesión y de propiedad.

**Token en la API:** se pide con `GET /api/auth/csrf` y se envía en el header `X-CSRF-Token` en toda escritura.

**Renovación tras login y logout:** el login regenera la sesión, por lo que el token anterior deja de valer. Hay que volver a pedir un token (`GET /api/auth/csrf`) después de ingresar y después de salir. En el navegador se obtiene al abrir otra página con formulario.

> Un token válido **no** da permiso: si otra cuenta envía un token válido de su propia sesión sobre una reserva ajena, pasa el CSRF pero recibe `403` en el control de propiedad.

---

## 9. Límite de intentos de login

- Un **único limitador compartido** (`src/middleware/limite-ingreso.js`) se aplica a `POST /auth/login` y `POST /api/auth/login`.
- Configuración: ventana de **15 minutos**, **5 fallos por IP**; el **sexto** fallo recibe `429` con la cabecera `Retry-After`.
- Los ingresos exitosos no cuentan (`skipSuccessfulRequests`).
- Cambiar de `/auth/login` a `/api/auth/login` **no** da otros cinco intentos: el contador es el mismo.
- Los envíos rechazados por CSRF no llegan al limitador, por lo tanto no cuentan como intentos.
- La respuesta ante credenciales incorrectas sigue siendo genérica (no revela si el email existe).

**Limitaciones que hay que tener presentes:**

- ⚠️ **El contador está en memoria del proceso**: se pierde al reiniciar el servidor y no sirve para varios servidores. **No es lo mismo que el almacenamiento de sesiones**, que sí vive en MongoDB (`connect-mongo`) y sobrevive a los reinicios.
- ⚠️ **Varias personas pueden compartir la misma IP** (misma red, oficina, institución) y por lo tanto compartir el límite.
- Es una práctica para aprender el mecanismo; no es una política completa contra abuso. El almacenamiento compartido del contador se decide al desplegar (unidad 17).

---

## 10. Cabeceras de seguridad (Helmet)

Helmet se monta **antes** de los archivos estáticos y de las rutas. Envía, entre otras, `Content-Security-Policy` y `X-Content-Type-Options: nosniff`.

- En **desarrollo** (`NODE_ENV` distinto de `production`) se desactivan HSTS y `upgrade-insecure-requests`, para que `localhost` siga funcionando con HTTP.
- En **producción** ambos se habilitan. Eso **no configura HTTPS por sí mismo**: TLS y proxy se tratan en la unidad 17. No se activó `trust proxy`.
- Se comprobó que CSS, scripts locales y formularios siguen funcionando con la CSP activa. COMPLETAR (anotá si tuviste que ajustar algo).

---

## 11. Reservas antiguas sin propietario

Si se conserva una base con reservas creadas antes de este trabajo (sin `propietario`):

- Siguen siendo **consultables** (la lectura pública no cambia).
- **Nadie puede modificarlas ni eliminarlas**: `comprobarPropiedad` responde `403` porque no hay dueño que coincida.
- **No se asignan automáticamente** a la cuenta que esté usando la aplicación.
- Migrar datos históricos requiere una decisión explícita y queda fuera del alcance de este trabajo.
- Para esta práctica se usó una base nueva (`reservas_salas_u15`) y se crearon reservas nuevas con propietario. No se borraron bases anteriores.

---

## 12. Rutas principales

> Ajustá los nombres de los formularios web a los que usa tu proyecto. **COMPLETAR** lo que difiera.

### API (JSON)

| Método | Ruta                      | Sesión | CSRF | Descripción                                         |
| ------ | ------------------------- | ------ | ---- | --------------------------------------------------- |
| GET    | `/api/auth/csrf`          | No     | No   | Devuelve el token de la sesión actual               |
| GET    | `/api/auth/sesion`        | No     | No   | Estado de la sesión                                 |
| POST   | `/api/auth/registro`      | No     | Sí   | Registro de cuenta                                  |
| POST   | `/api/auth/login`         | No     | Sí   | Ingreso (con límite de intentos)                    |
| POST   | `/api/auth/salir`         | Sí     | Sí   | Cierre de sesión                                    |
| GET    | `/api/reservas`           | No     | No   | Listado público (texto, filtros, orden, paginación) |
| GET    | `/api/reservas/:id`       | No     | No   | Detalle público                                     |
| POST   | `/api/reservas`           | Sí     | Sí   | Alta; el propietario sale de la sesión              |
| PUT    | `/api/reservas/:id`       | Sí     | Sí   | Reemplazo (solo el dueño)                           |
| PATCH  | `/api/reservas/:id`       | Sí     | Sí   | Modificación parcial (solo el dueño)                |
| DELETE | `/api/reservas/:id`       | Sí     | Sí   | Eliminación (solo el dueño)                         |
| GET    | `/api/reservas/:id/autor` | Sí     | No   | Cuenta creadora (solo el dueño)                     |

### Web (EJS)

| Método     | Ruta                                             | Descripción                                              |
| ---------- | ------------------------------------------------ | -------------------------------------------------------- |
| GET        | `/reservas`                                      | Listado público con búsqueda, filtros, orden y páginas   |
| GET        | `/reservas/:id`                                  | Detalle (acciones visibles solo para el dueño)           |
| GET / POST | `/reservas/nueva` · `/reservas`                  | Formulario y alta                                        |
| GET / POST | `/reservas/:id/editar`                           | Edición completa (solo el dueño)                         |
| GET / POST | `/reservas/:id/<cambio-parcial>`                 | Cambio parcial (solo el dueño). COMPLETAR el nombre real |
| GET / POST | `/reservas/:id/eliminar`                         | Confirmación y eliminación (solo el dueño)               |
| GET        | `/reservas/:id/autor`                            | Cuenta creadora (solo el dueño)                          |
| GET / POST | `/auth/registro` · `/auth/login` · `/auth/salir` | Cuentas y sesión                                         |

---

## 13. Secuencia de pruebas con Postman

**Entorno:** variables `baseUrl = http://localhost:3000`, `csrfToken` (vacío) e `idReserva`. Administrador de cookies **habilitado**. No se exportan tokens ni credenciales en la colección.

| #   | Solicitud                                                                  | Detalle                                                              | Esperado                                       |
| --- | -------------------------------------------------------------------------- | -------------------------------------------------------------------- | ---------------------------------------------- |
| 1   | `GET {{baseUrl}}/api/auth/csrf`                                            | Guardar `csrfToken`; conservar la cookie                             | `200`                                          |
| 2   | `POST /api/auth/registro`                                                  | JSON de cuenta ficticia + header `X-CSRF-Token`                      | `201`                                          |
| 3   | `POST /api/auth/login`                                                     | Credenciales + token                                                 | `200`                                          |
| 4   | `GET /api/auth/csrf`                                                       | Guardar el token de la **sesión nueva**                              | `200`                                          |
| 5   | `POST /api/reservas`                                                       | Todos los campos válidos, **sin** `propietario`. Guardar `idReserva` | `201`; el propietario lo asigna el servidor    |
| 6a  | `PUT /api/reservas/{{idReserva}}`                                          | Todos los campos editables                                           | `200`                                          |
| 6b  | `PATCH /api/reservas/{{idReserva}}`                                        | Una modificación permitida                                           | `200`                                          |
| 6c  | `DELETE /api/reservas/{{idReservaDescartable}}`                            | Reserva descartable                                                  | `204`                                          |
| 7a  | `POST /api/auth/salir`                                                     | Con token                                                            | `200`                                          |
| 7b  | `GET /api/auth/csrf` → login con la **otra cuenta** → `GET /api/auth/csrf` | Token anónimo, ingreso y token nuevo                                 | `200`                                          |
| 7c  | `PUT`, `PATCH` y `DELETE` sobre una reserva de la primera cuenta           | Cuerpos válidos, ID existente                                        | `403`; datos sin cambios (verificar con `GET`) |
| 8a  | Escritura **sin** header `X-CSRF-Token`                                    | —                                                                    | `403`                                          |
| 8b  | Escritura con token de sesión anónima, sin login                           | Quitar cookies, pedir token, no ingresar                             | `401`                                          |

> **Importante:** para las pruebas de permiso se usan cuerpos válidos e identificadores existentes, así no se confunde un `400` de validación con un `403` de autorización.

**Nota sobre el 403 sin token:** si falta el token, el middleware CSRF responde `403` _antes_ de llegar al control de sesión. Ese `403` no significa que la ruta haya olvidado controlar la sesión; por eso el `401` anónimo se demuestra con un token válido de una sesión anónima.

---

## 14. Matriz de resultados

Completar la columna **Obtenido** con lo que realmente observaste.

| Caso                                                        | Interfaz       | Esperado                                                     | Obtenido                                                                                                          |
| ----------------------------------------------------------- | -------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Visita pública: consulta con texto, filtro, orden y páginas | API            | `200`                                                        | Web: búsqueda "Ana" 2 resultados, Sala Norte 2, personas-asc y personas-desc coherentes, 4 reservas en 2 páginas. |
| Visita pública: listado y búsqueda sin login                | Web            | Funciona sin login                                           | API: 200 con datos, pagina, limite, total, paginas; orden=cualquiera y limite=21 dan 400                          |
| Sin sesión, token válido, escritura                         | API            | `401`                                                        |                                                                                                                   |
| Sin sesión, token válido, escritura                         | Web            | Redirección al login                                         |                                                                                                                   |
| Dueño + token válido: alta                                  | API            | `201`                                                        |                                                                                                                   |
| Dueño + token válido: PUT / PATCH                           | API            | `200` / `200`                                                |                                                                                                                   |
| Dueño + token válido: DELETE                                | API            | `204`                                                        |                                                                                                                   |
| Dueño + token válido: alta, edición, cambio, eliminación    | Web            | Operaciones permitidas                                       |                                                                                                                   |
| Otra cuenta + token válido: PUT / PATCH / DELETE ajenos     | API            | `403`, datos sin cambios                                     |                                                                                                                   |
| Otra cuenta: acciones, URL directa y POST ajenos            | Web            | Sin acciones visibles; URL directa y POST: `403`             |                                                                                                                   |
| Token ausente, incorrecto o de otra sesión                  | API            | `403`                                                        |                                                                                                                   |
| Token ausente, incorrecto o de otra sesión                  | Web            | Envío `403`; recargar formulario                             |                                                                                                                   |
| Registro sin propietario (antiguo)                          | API            | Lectura sí; escritura `403`                                  |                                                                                                                   |
| Registro sin propietario (antiguo)                          | Web            | Consultable sin acciones propias                             |                                                                                                                   |
| Lectura privada de la cuenta creadora                       | API            | `200` sin hash (dueño)                                       |                                                                                                                   |
| Lectura privada de la cuenta creadora                       | Web            | Página privada (dueño)                                       |                                                                                                                   |
| Cinco fallos de login                                       | API / Web      | `401` en cada fallo                                          |                                                                                                                   |
| Sexto fallo de login en la ventana                          | API / Web      | `429` con `Retry-After` en ambas entradas                    |                                                                                                                   |
| Cabeceras Helmet presentes                                  | Respuesta HTTP | `Content-Security-Policy`, `X-Content-Type-Options: nosniff` |                                                                                                                   |
| CSS, scripts locales y formularios                          | Web            | Siguen funcionando                                           |                                                                                                                   |

---

## 15. Evidencias

Para cada prueba se registra: **método o formulario, cuenta utilizada, estado esperado, estado obtenido y verificación posterior de los datos.** Las capturas usan datos ficticios y **ocultan** contraseñas, tokens, cookies y URI privadas.

| Evidencia                                          | Método / formulario             | Cuenta                        | Esperado                                            | Obtenido | Verificación posterior | Captura              |
| -------------------------------------------------- | ------------------------------- | ----------------------------- | --------------------------------------------------- | -------- | ---------------------- | -------------------- |
| Consulta sin login (texto, filtro, orden, páginas) | `GET /api/reservas` y web       | Ninguna                       | Todo funciona                                       |          |                        | `capturas/01-...png` |
| Alta web                                           | Formulario web                  | Cuenta 1                      | Dueño asignado desde la sesión                      |          |                        |                      |
| Alta API                                           | `POST /api/reservas`            | Cuenta 1                      | `201`, dueño asignado desde la sesión               |          |                        |                      |
| Operaciones propias                                | PUT / PATCH / DELETE y POST web | Cuenta 1                      | Permitidas                                          |          |                        |                      |
| Operaciones ajenas                                 | PUT / PATCH / DELETE y POST web | Cuenta 2                      | Todas rechazadas (`403`)                            |          | Datos sin cambios      |                      |
| URL directa de edición ajena                       | `GET /reservas/:id/editar`      | Cuenta 2                      | `403` aunque el botón no exista                     |          |                        |                      |
| Token ausente                                      | Escritura sin token             | Cuenta 1                      | `403`, sin escritura                                |          | Datos sin cambios      |                      |
| Token anterior al login                            | Escritura con token previo      | Cuenta 1                      | `403`, sin escritura                                |          | Datos sin cambios      |                      |
| Consulta privada del autor                         | `GET /api/reservas/:id/autor`   | Dueño / otra cuenta / anónimo | `200` / `403` / `401`, sin hash                     |          |                        |                      |
| Cinco fallos y sexto intento                       | Login web y API                 | —                             | `401` ×5 y luego `429` en ambas entradas            |          |                        |                      |
| Cabeceras y páginas                                | Respuesta HTTP + navegador      | —                             | Helmet presente; recursos y formularios funcionales |          |                        |                      |

---

## 16. Revisión de dependencias (`npm audit`)

Comandos ejecutados:

```bash
npm run format
npm run check
npm audit
```

- Resultado de `npm run check`: COMPLETAR
- Resultado de `npm audit`: COMPLETAR (cantidad y gravedad de avisos)
- Avisos relevantes y decisión tomada: COMPLETAR

> No se aplicó `npm audit fix --force`: puede introducir cambios incompatibles y debe evaluarse y probarse antes de aplicarse.

---

## 17. Estructura del proyecto

```
.
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
├── public/                      # estáticos (CSS, JS local, imágenes)
├── scripts/
├── views/
│   ├── auth/                    # login.ejs, registro.ejs
│   ├── partials/                # encabezado.ejs
│   └── reservas/                # lista, detalle, nueva, editar, eliminar, autor, ...
└── src/
    ├── index.js
    ├── app.js                   # Helmet, sesión, CSRF, routers
    ├── config/                  # base-datos.js, sesion.js
    ├── modelos/                 # reserva.js (con propietario), usuario.js
    ├── servicios/               # reservas-mongo.js (comprobarPropiedad, obtenerAutor, ...)
    ├── controladores/           # reservas.js, auth.js
    ├── middleware/              # csrf.js, limite-ingreso.js, errores.js, autenticacion.js, ...
    └── rutas/                   # reservas.js, reservas-api.js, auth.js
```

> Ajustá los nombres de carpetas y archivos a los que realmente tiene tu proyecto.
