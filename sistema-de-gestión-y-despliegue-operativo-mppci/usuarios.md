# Cuentas de Prueba y Acceso Institucional

> **Documento de seguridad.** Este archivo no contiene contraseñas, cédulas, correos ni teléfonos de funcionarios. Los datos de demostración se generan con valores sintéticos.

## Entorno local

1. Configure la contraseña de bootstrap del primer administrador en el archivo `.env` local:

   ```bash
   BOOTSTRAP_ADMIN_PASSWORD="una-clave-institucional-de-al-menos-12-caracteres"
   ```

2. Inicie el sistema con `npm run dev`.

3. El primer acceso debe realizarse con el identificador del usuario `SUPER_ADMIN` y la contraseña de bootstrap definida. El sistema exigirá la formalización y el cambio a una contraseña personal.

4. Para habilitar a otros funcionarios, un `SUPER_ADMIN` debe asignarles una contraseña temporal desde el panel de gestión de usuarios. El funcionario deberá formalizar su cuenta en el primer ingreso.

## Reglas

- No se aceptan credenciales por defecto.
- No existe autenticación local sin servidor.
- Las cuentas se bloquean tras cinco intentos fallidos.
- La recuperación automática de contraseña permanece deshabilitada hasta que exista un canal institucional seguro de entrega del código de verificación.
- Los datos personales de demostración son sintéticos (`usuarioN@example.invalid`, cédulas `V-9000...`).

## ¿Olvidó su contraseña?

Contacte al administrador institucional del sistema. La recuperación automática no está habilitada en esta versión.
