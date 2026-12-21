# Manual del Operador — SGDO-VSCC

**Referencias:** [10_MANUAL_DE_USUARIO.md](../10_MANUAL_DE_USUARIO.md) · [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](../02_ARQUITECTURA_Y_FLUJO_USUARIO.md)

## 1. Ingreso

1. Abrir la URL institucional.
2. Ingresar identificación y contraseña.
3. Si el administrador asignó una contraseña provisional, el sistema abrirá la formalización para definir la contraseña definitiva y la foto. Si la cuenta está precargada sin contraseña, ingresar el código de invitación y completar la formalización (cédula, teléfono, foto y nueva contraseña). Si su solicitud pública fue aprobada, ingrese directamente con la contraseña que definió al solicitarla.

## 2. Captura según periodicidad

| Periodicidad | Cuándo cargar | Límite |
|---|---|---|
| Diaria | Todos los días, fecha actual | 23:59 hora de Venezuela |
| Semanal | Solo viernes | 23:59 |
| Mensual directa | Solo último viernes del mes | 23:59 |

En la planilla del ente:
1. Seleccionar la pestaña correspondiente (Diaria/Semanal/Mensual).
2. Completar variables primarias y meta; el valor resultante se calcula con la fórmula SCIC.
3. Pulsar **Borrador** para guardar o **Enviar a revisión** para iniciar la aprobación del coordinador.
4. En el bloque **Mensual directo** del último viernes usar sus botones propios **Borrador mensual** / **Enviar mensual a revisión**.
5. La pestaña **Mensual** es de solo lectura: muestra consolidado, método, fuentes y advertencias.

## 3. Seguimiento y correcciones

- Si el coordinador **observa**, la captura pasa a `OBSERVADO`; corregir y reenviar (`CORREGIDO` → `EN_REVISION`).
- `EN_REVISION` no permite edición.
- `APROBADO` es carga definitiva e inmutable.
- Consultar historial y estado en el panel **Flujo RACI de Aprobación**.

## 4. Buenas prácticas

- No compartir credenciales ni dispositivo vinculado.
- No usar el navegador en equipos no confiables; cerrar sesión al finalizar.
- Si no hay conexión, el borrador queda en IndexedDB y se sincroniza al volver.
