# Plan de desarrollo v2: plataforma con cuentas y licencias

Fecha: 23 de diciembre de 2026. Estado: reglas definidas; fases 1 a 5 en curso.
Continúa a `PLAN_DE_DESARROLLO.md` (v1, clave de cangrejos de uso local).

## 1. Objetivo

Convertir la aplicación local en una plataforma web, y más adelante móvil, donde se accede con cuenta y licencia vigente, con varias extensiones de especies (cangrejos, tiburones, caracoles, etc.).

## 2. Derechos sobre el contenido

Cubiertos (confirmado por el equipo). Conviene guardar la autorización junto a la documentación legal del proyecto.

## 3. Roles

| Rol | Cómo se crea | Puede |
|---|---|---|
| Administrador | Solo por otro administrador, nunca desde el registro | Editar contenido, publicar versiones, gestionar cuentas y licencias, ver pagos, activar licencias a mano, generar códigos de prueba, crear grupos y asignarlos a un profesor |
| Profesor o representante | Registro como "Profesor" | Comprar paquetes para varios grupos, ver y compartir códigos, ver alumnos, quitarlos y reasignar lugares, usar las extensiones contratadas |
| Usuario regular | Registro como "Usuario" | Comprar su licencia o canjear un código, usar las extensiones |

- El rol por sí solo no da acceso: lo da una licencia vigente. Así, registrarse como profesor sin serlo no regala nada, y no hace falta aprobar cuentas. Si habrá descuentos para docentes, entonces sí conviene verificarlos.
- El profesor ve de sus alumnos solo lo necesario (nombre, correo, vigencia).

## 4. Reglas de licencias

### Conceptos

- **Licencia:** el acceso de **una persona** a **una o más extensiones**. El usuario individual la compra para su cuenta; en un grupo, cada integrante obtiene la suya al canjear el código del grupo.
- **Paquete (grupo):** todas sus licencias abren las mismas extensiones. **Mínimo 20**; a partir de ahí el profesor elige la cantidad que quiera. Un profesor puede tener varios, cada uno con extensiones distintas.
- **Compra individual:** el usuario elige una o más extensiones para su cuenta. También puede comprar extensiones extra aunque esté en un grupo.
- El mínimo de 20 cuenta licencias (personas), sin importar cuántas extensiones incluyan.

### Precios y descuentos

Cada extensión recibe **un solo** descuento y después se suman los precios.

**Paquetes de grupo.** La primera extensión tiene el descuento por cantidad; la segunda y siguientes, 20 % (no el de cantidad).

| Licencias | Descuento en la primera extensión |
|---|---|
| 20 a 30 | 30 % |
| 31 a 50 | 35 % |
| 51 o más | 40 % |

**Precio base provisional: 100 MXN por extensión** por 6 meses. Ejemplo (grupo de 25): 70 + 80 = 150 MXN por persona; 3750 MXN en total. Con una tercera extensión: 70 + 80 + 80 = 230 MXN.

**Compra individual.** La primera extensión de cada compra va a precio completo; la segunda y siguientes de esa misma compra, 20 %. No cuenta lo comprado antes. Ejemplo: quien ya tiene una y luego compra dos juntas paga 100 + 80.

**En pantalla.**

- Los precios base son visibles.
- Se anuncia abiertamente que hay descuento al comprar más extensiones (mostrando el 20 %) y al comprar más licencias de grupo.
- Los porcentajes por cantidad de integrantes (30, 35 y 40 %) no se muestran. El costo del paquete aparece al ingresar la cantidad y pedir el total.

### Agregar integrantes a un paquete

- El profesor puede agregar una o varias licencias a la vez, desde 1.
- Se cobran al mismo precio por persona que las originales (se guarda en el paquete), aunque la suma pase a otro tramo.
- Vencen junto con el paquete y se cobran completas. La pantalla muestra el tiempo restante antes de pagar.

### Renovación de paquetes

- Una semana antes de vencer aparece un aviso en el grupo, con la opción de pagar la renovación.
- El precio **se recalcula** con los precios vigentes y el tramo que corresponda a la nueva cantidad.
- El mínimo sigue siendo 20.
- El profesor puede agregar o quitar extensiones, dejando al menos una. Cada extensión extra tiene el 20 % de descuento; la primera sigue con el descuento por cantidad.
- Si la nueva cantidad es menor que los integrantes activos, el sistema lo advierte y, antes de pagar, el profesor elige: quitar de la lista a quienes ya no siguen, o reiniciar la lista completa.
- Si no hay que quitar a nadie, se conservan alumnos y código.
- Si no se renueva, el paquete se pierde: hay que crear uno nuevo, con otro código, y los alumnos deben canjearlo.
- Al renovar, la nueva fecha es la anterior más 6 meses, aunque se pague antes.
- Se puede renovar hasta la fecha de vencimiento; después el paquete se pierde. El aviso sale 7 días antes (conviene enviarlo también por correo).

### Reiniciar la lista de integrantes

- Botón permanente en la administración del grupo, con confirmación.
- Todos pierden el acceso del paquete hasta volver a ingresar el código; lo comprado por cada uno vuelve a su fecha anterior.
- No cambia la fecha de vencimiento del paquete.
- Se genera un código nuevo y el anterior queda anulado.

### Códigos de prueba

El administrador genera códigos de acceso gratuitos para instituciones o grupos de prueba, eligiendo extensiones y número de lugares, sin el mínimo de 20. Funcionan como cualquier otra licencia: 6 meses (desde que se generan), un código por grupo y las mismas reglas de sesiones.

### Vigencia

| Compra | Vigencia |
|---|---|
| Individual | 6 meses desde la compra |
| Paquete de grupo | **Una sola fecha para todos:** 6 meses desde la compra del paquete, sin importar cuándo canjee cada quien. No hay periodo de gracia |

Las fechas las calcula el servidor. Renovar una compra individual antes del vencimiento suma 6 meses a la fecha de vencimiento.

### Profesor

- Tiene acceso a todas las extensiones de todos sus paquetes, **desde la compra**, sin gastar una licencia del grupo.
- Su acceso vence en la misma fecha que el paquete.
- De cada paquete ve: datos de lo contratado, tiempo restante, código de acceso y alumnos que lo canjearon.
- Puede quitar alumnos. Quien ocupe el lugar tiene acceso hasta la fecha del paquete.
- Al quitar a un alumno, este pierde lo que recibió por ese paquete; lo que compró por su cuenta no cambia.

### Alumno que ya tiene una extensión incluida en el paquete

- Se extiende **automáticamente**, sin preguntar: queda con la fecha más lejana entre la suya y la del paquete.
- Si lo quitan del grupo, vuelve a la fecha que tenía comprada antes del canje. Si ya pasó, queda vencida.
- La fecha de compra nunca se sobrescribe: lo recibido por el paquete se guarda como un registro aparte (tabla `grants`) que se anula al quitar al alumno.

### Grupos creados por el administrador

Para maestros que pagan por transferencia. El cobro se maneja fuera del sistema.

- El administrador elige extensiones, número de integrantes y el profesor que administrará el grupo.
- El grupo aparece en la cuenta del profesor y funciona como cualquier otro.
- Sin mínimo de 20 y con vigencia de 6 meses desde su creación.
- Renovación: el profesor paga por fuera (efectivo o transferencia) y el administrador renueva el grupo desde su panel. Sin pago en línea ni mínimo de 20.
- El profesor recibe el mismo aviso de vencimiento, con la indicación de contactar al administrador.
- Se les aplica el descuento de grupo más bajo (30 %), aunque tengan menos de 20 integrantes, y el 20 % en extensiones extra. El panel muestra el importe a cobrar como referencia.

### Ajustes del administrador por grupo

- Cambiar los descuentos de un grupo concreto. El valor se conserva en sus renovaciones y en los integrantes agregados.
- Cambiar las extensiones que desbloquea, en cualquier momento. El cambio es inmediato y no modifica la fecha de vencimiento; lo comprado por cada alumno no se toca.
- Cada cambio queda en la bitácora.
- Aplica a todos los grupos. Cambiar extensiones de un grupo ya pagado no genera cobro ni reembolso.

### Sesiones

- Máximo **3 sesiones activas** por cuenta (por ejemplo, celular, iPad y computadora). No se identifican los aparatos.
- Al abrir una cuarta, se cierra la que lleve más tiempo sin usarse y se avisa al usuario.
- Un dispositivo sin conexión se entera al reconectarse.

### Tope de reemplazos

- Cada paquete admite, por periodo de vigencia, un número de cuentas distintas igual a sus lugares más un 20 % (redondeado hacia abajo). Con 20 lugares, hasta 24 cuentas.
- Quien ya estuvo y vuelve a entrar (por ejemplo, tras reiniciar la lista) no cuenta de nuevo.
- El tope se reinicia al renovar. El administrador puede ampliarlo en casos especiales.

### Protección contra el mal uso de códigos

1. Claves aleatorias; el canje es una operación atómica que no puede superar los lugares pagados.
2. Un solo código por grupo, para todas sus licencias. Cada cuenta ocupa como máximo un lugar. El profesor puede quitar intrusos y generar un código nuevo, que anula el anterior.
3. Todo el paquete vence en la misma fecha, así que acumular lugares para uso propio no sirve.
4. Límite de intentos fallidos y bitácora de canjes, bajas y reasignaciones.

## 5. Arquitectura

Hoy los datos (`keys.json`, `taxa.json`) van dentro del JavaScript de la página. Poner una pantalla de inicio de sesión encima **no protege nada**: cualquiera puede extraerlos. Los datos deben salir del paquete y entregarse desde el servidor, solo a quien tenga licencia vigente.

La parte difícil ya está preparada: `createEngine(data)` recibe los datos como parámetro, así que el motor y sus pruebas se conservan.

### Opciones para servidor y datos

| Opción | A favor | En contra |
|---|---|---|
| **Supabase** (PostgreSQL, autenticación, permisos por fila, archivos, funciones) | Datos relacionales, ideal para licencias y códigos. Poco servidor que mantener. Es PostgreSQL estándar | Las reglas de permisos (RLS) hay que diseñarlas y probarlas con cuidado |
| Firebase | Muy bueno sin conexión en móvil | Base no relacional: reportes y licencias en volumen son más incómodos. Más dependencia del proveedor |
| Servidor propio (Node + PostgreSQL) | Control total | El equipo mantiene seguridad, correos, respaldos y despliegue |

Recomendación: **Supabase**. Referencia de costo a diciembre de 2026 (verificar en https://supabase.com/pricing): plan gratuito con 500 MB de base y pausa tras una semana sin actividad; plan Pro desde 25 USD al mes. Desarrollar en el gratuito y lanzar en Pro.

### Modelo de datos inicial

```
profiles        id, nombre, correo, rol (admin | profesor | usuario)
products        id, nombre, precio, moneda, meses (6)
orders          id, comprador_id, cantidad, total, estado, proveedor, referencia_pago
packages        id, order_id, profesor_id, nombre_grupo, origen, lugares, codigo, descuento_grupo, descuento_extra, precio_por_persona, comprado_en, vence_en
package_extensions  package_id, extension_id
seats           id, package_id, user_id, estado
grants          id, user_id, extension_id, origen (compra | paquete), seat_id, starts_at, expires_at, anulado_en
sessions        id, user_id, creada_en, ultimo_uso
extensions      id (cangrejos, tiburones...), nombre
content_versions id, extension_id, version, estado (borrador | publicada), datos, publicada_en
audit_log       quién, qué, cuándo
```

### Edición de datos por el administrador

1. El contenido vive como versiones por extensión (el mismo formato JSON de hoy, más imágenes en almacenamiento).
2. El administrador edita un borrador.
3. Antes de publicar se ejecutan las validaciones que ya existen (destinos válidos, sin ciclos, todo alcanzable).
4. Publicar crea una versión nueva; se puede volver a la anterior.

La primera entrega puede ser "subir archivo, validar, publicar". El editor visual de claves es bastante más trabajo y puede llegar después.

## 6. Pagos: Paddle con formulario integrado (decidido)

Paddle actúa como revendedor oficial: vende en su nombre, gestiona los impuestos de cada país y muestra precios en moneda local. Se usará su **checkout integrado** (inline) con Paddle.js, dentro de una pantalla propia de la plataforma. Los datos de tarjeta se capturan en un marco de Paddle, así que nuestro sistema no los toca.

### Estética

- Se puede ajustar: fuente, tamaños, colores de botones y campos, bordes, esquinas, espaciado, y tema claro u oscuro (acompaña al interruptor actual).
- No se puede cambiar el pie de Paddle, y no se admite CSS libre dentro del marco.
- La fuente disponible es la de Paddle por defecto o una del sistema; comprobar en pruebas cuánto se acerca a Figtree.

### Lo que debe mostrar nuestra pantalla

El marco no muestra los productos ni los totales: hay que dibujarlos nosotros con los datos que entrega Paddle.js.

- Descripción de lo que se compra y cantidad.
- Subtotal, impuestos y total, con la moneda.
- El marco completo de Paddle, incluido su pie.
- Enlace a la política de reembolso, si es distinta de la de Paddle.

### Configuración

- El servidor calcula cantidades y descuentos, valida el mínimo de 20 y crea la transacción en Paddle con esos precios (verificar en el entorno de pruebas). Los pagos son únicos, no suscripciones. Agregar integrantes es una transacción aparte ligada al paquete.
- La licencia se crea al recibir el webhook `transaction.completed` en una función del servidor: verificar la firma `Paddle-Signature`, comprobar producto y cantidad y procesar cada evento una sola vez.
- Reembolsos y contracargos anulan las licencias correspondientes.

### Requisitos para cobrar en producción

- Cuenta de Paddle aprobada (confirmar que acepta a la empresa y este tipo de producto).
- Dominio aprobado por Paddle; cada subdominio se aprueba por separado.
- Páginas públicas de términos, privacidad y reembolsos, y un medio de contacto.

Se desarrolla primero en el entorno de pruebas (sandbox). Consultar con su contador cómo facturar (CFDI) al vender a través de un revendedor.

En la app móvil este formulario no aplica: ver las reglas de las tiendas en la sección 7.

## 7. Aplicación móvil y uso sin conexión

| Opción | A favor | En contra |
|---|---|---|
| PWA (la web instalable) | Lo más barato, un solo código | Almacenamiento sin conexión menos confiable en iOS, sin presencia en tiendas |
| **Capacitor** (la web empaquetada como app) | Reutiliza casi todo el código React | Menos "nativa" |
| React Native / Expo | Mejor sensación nativa | Hay que rehacer la interfaz (se conserva el motor) |

Recomendación: **Capacitor**.

Uso sin conexión:

- Cada extensión es un paquete descargable (datos e imágenes) con número de versión.
- Al iniciar sesión con conexión, el servidor entrega un permiso firmado con la fecha de vencimiento; la app lo comprueba sin conexión.
- Exigir reconexión cada cierto tiempo (por ejemplo, 30 días) para detectar anulaciones y relojes alterados.
- Contenido descargado nunca es imposible de copiar; se trata de hacerlo poco práctico.

### Reglas de las tiendas (revisadas en diciembre de 2026)

La web no necesita cambios. La app móvil sí:

| Punto | Apple | Google Play |
|---|---|---|
| Entrar con la cuenta y usar lo comprado en la web | Permitido si lo mismo también se puede comprar dentro de la app con el sistema de Apple (3.1.3(b)) | Permitido si la app no vende nada |
| Canjear códigos dentro de la app | No permitido como regla (3.1.1) | Tratarlo como desbloqueo: hacerlo en la web |
| Enlazar al pago en la web | Fuera de EE. UU., solo con un permiso especial | No permitido; sí se puede mencionar la web sin enlace |

Decisiones de diseño para la app:

- El canje de códigos y las compras de grupo se hacen en la web. La app solo inicia sesión y muestra lo que la cuenta ya tiene.
- Android: la app no vende nada.
- iOS: prever compra individual con el sistema de Apple (se integrará en la fase móvil, con su comisión). La venta a profesores podría entrar en la excepción para organizaciones (3.1.3(c)), pero no es seguro.
- Incluir eliminación de cuenta dentro de la app.
- Ofrecer funciones propias de app (uso sin conexión); una web simplemente empaquetada puede ser rechazada (4.2).
- Preparar una cuenta de prueba para los revisores.

Fuentes: https://developer.apple.com/app-store/review/guidelines/ y https://support.google.com/googleplay/android-developer/answer/10281818. Es una lectura no legal; volver a revisar antes de la fase móvil.

## 8. Fases

Cada fase termina con algo que se puede probar.

| Fase | Trabajo | Entregable verificable |
|---|---|---|
| 0. Preparación | Cuentas de Supabase y Paddle (sandbox), repositorio privado | Accesos listos para el equipo |
| 1. Base | Proyecto Supabase (desarrollo y producción), rutas en la web, despliegue, CI con pruebas y lint | La web actual publicada en un entorno privado |
| 2. Cuentas | Registro como profesor o usuario, inicio de sesión, verificación de correo, recuperar contraseña, permisos por rol, máximo 3 sesiones | Cada rol ve solo su panel; una cuarta sesión cierra la más antigua; nadie lee datos ajenos |
| 3. Contenido protegido | Datos en el servidor, extensiones preparadas para recibir información e imágenes después, carga bajo licencia | Sin licencia no se obtiene el contenido ni pidiéndolo directo al servidor |
| 4. Grupos y licencias | Código por grupo, canje, fecha única, extensión automática de lo repetido, quitar alumnos, reiniciar lista, tope de reemplazos, panel del profesor, grupos creados por el administrador, códigos de prueba | Un profesor comparte su código y los alumnos entran. **Piloto posible** |
| 5. Administración | Cuentas y licencias, descuentos y extensiones por grupo, renovación de grupos externos, publicar contenido, bitácora | El administrador ajusta un grupo y corrige una ficha sin tocar código |
| 6. Pagos | Paddle integrado, webhooks, compra individual y de grupo, precios y descuentos, agregar integrantes, renovación, avisos a 7 días, reembolsos | Compra y renovación de prueba de punta a punta; pruebas de precios y fechas |
| 7. Lanzamiento | Términos, privacidad y reembolsos, aprobación en Paddle, respaldos probados, monitoreo, revisión de seguridad | Versión pública |
| 8. Móvil | Capacitor, paquetes descargables, uso sin conexión, eliminar cuenta, compra con el sistema de Apple en iOS, publicación en tiendas | Identificar un cangrejo en modo avión |
| 9. Extensiones | Información e imágenes de cangrejos, tiburones, caracoles, etc. | Nueva extensión publicada sin cambiar el código |

**Avance de la fase 1:** hechos las rutas, la integración continua y la conexión con el proyecto de Supabase de desarrollo. Faltan el proyecto de producción y el despliegue privado.

**Avance de la fase 2:** programados registro, inicio de sesión, recuperación de contraseña, paneles por rol y máximo de 3 sesiones (`src/auth/`, `supabase/migrations/0001_cuentas.sql`), con pruebas. Falta ejecutar la migración en Supabase y probar con el proyecto real.

**Avance de la fase 3:** datos fuera de la aplicación publicada, tablas de extensiones, versiones y licencias con sus permisos, depósito privado de imágenes (`supabase/migrations/0002_contenido.sql`, `supabase/seed/cangrejos.sql`), con pruebas. Falta ejecutarlo en Supabase y mostrar en la aplicación las imágenes guardadas en el servidor (cuando existan).

**Avance de la fase 4:** programados grupos con código, canje, fecha única, quitar y restaurar alumnos, reiniciar lista, tope de reemplazos, panel del profesor, y creación, ajuste y renovación de grupos por el administrador (`supabase/migrations/0003_grupos.sql`, `src/groups/`), con pruebas. El acceso de los integrantes se calcula a partir del grupo, sin copiar fechas. Falta ejecutarlo en Supabase y probarlo.

**Avance de la fase 5:** cuentas, licencias a mano, publicar y restaurar contenido con validación, y bitácora (`supabase/migrations/0004_administracion.sql`, `src/admin/`). Las migraciones 0001 a 0003 se probaron contra Supabase de desarrollo (`scripts/prueba_real.mjs`); falta ejecutar la 0004.

Orden: 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. La fase 9 puede empezar (preparar datos) en cualquier momento después de la 3.

## 9. Trabajo en equipo y riesgos

- Ramas por tarea y revisión antes de unir a `main`; secretos fuera del repositorio; cambios de base de datos como migraciones versionadas.
- Posible reparto: cuentas y licencias; interfaz y paneles; datos de extensiones.
- Datos personales: habrá alumnos, quizá menores. Pedir lo mínimo y publicar aviso de privacidad (en México, ley de protección de datos personales en posesión de particulares).
- Riesgos principales: impuestos en ventas internacionales, rechazo en tiendas, permisos mal configurados en la base de datos.
- Claves distintas en futuras extensiones (más de dos opciones, otros rangos): revisar el formato con un segundo grupo de especies antes de fijarlo.

## 10. Decisiones

Tomadas:

- Empresa en México, clientes en todo el mundo.
- Pagos con Paddle, formulario integrado en la plataforma.
- Una licencia es una clave para una persona, con una o más extensiones. 6 meses.
- Individual: 6 meses desde la compra. Grupos: una sola fecha para todo el paquete, sin periodo de gracia.
- Paquete de grupo: mínimo 20 licencias. Un profesor puede tener varios.
- El profesor administra sus paquetes y accede a sus extensiones desde la compra.
- Máximo 3 sesiones activas por cuenta.
- Extensión repetida: se extiende automáticamente.
- El administrador puede crear grupos y asignarlos a un profesor (pagos por transferencia, fuera del sistema).
- Descuentos: en grupos, 30 %, 35 % o 40 % en la primera extensión según cantidad; 20 % desde la segunda extensión de una misma compra (grupo o individual).
- El precio de un paquete se muestra solo después de ingresar la cantidad.
- Un solo código por grupo.
- Se pueden agregar integrantes desde 1, al precio del paquete.
- Los paquetes se renuevan con aviso una semana antes; si no, se pierden.
- Sin prueba gratuita general; códigos de prueba para instituciones o grupos.
- La renovación se cobra a precios vigentes; mínimo 20.
- Al renovar con menos lugares se quitan integrantes o se reinicia la lista. El botón de reinicio queda siempre disponible.
- Precio base provisional: 100 MXN por extensión.
- Al reiniciar la lista se genera un código nuevo.
- Tope de reemplazos: 20 % de los lugares por periodo.
- En la app móvil no se canjean códigos; en iOS habrá compra con el sistema de Apple.
- Los integrantes agregados tarde pagan completo; el descuento de grupo lo compensa.
- Al renovar se pueden agregar extensiones, con 20 % en cada extra.
- Al renovar se pueden quitar extensiones, dejando al menos una.
- Durante el desarrollo, 100 MXN por extensión; el equipo avisará si cambia.
- Los códigos de prueba funcionan como cualquier otra licencia, 6 meses.

Pendiente fuera del desarrollo (antes de cobrar):

1. Aprobación de la cuenta y del dominio en Paddle; preguntar por comisiones en ventas de bajo importe.
2. Facturación con el contador.
3. Precios definitivos.
