# Catálogo y Diccionario de Datos del Sistema
## Sistema de Gestión y Despliegue Operativo (SGDO-VSCC)
**Documento:** `04_DICCIONARIO_DE_DATOS.md`  
**Referencia:** Catálogo SCIC (267 Indicadores Oficiales) y Tableros Especializados  

---

## 1. Macro-Indicadores Presidenciales (C-Level Executive)

| Código | Nombre del Indicador | Fórmula de Cálculo | Rango Óptimo | Unidad |
| :--- | :--- | :--- | :--- | :--- |
| **IEC** | Índice de Efectividad Comunicacional | Ponderado de alcance en Medios, Redes y Portales | >= 80.0 | % |
| **IRT** | Índice de Rendimiento de Transmisión | Promedio de operatividad TDA + Satelital + FM | >= 95.0 | % |
| **ICD** | Índice de Capacidad de Despliegue | Cobertura en los 335 Municipios del país | >= 70.0 | % |
| **EE** | Eficiencia Editorial | Balance de pases en vivo vs programados | >= 85.0 | % |
| **IBS** | Índice de Blindaje Situacional | Alertas tempranas resueltas antes de 2 horas | >= 90.0 | % |
| **TRMD** | Tasa de Respuesta a Matrices de Desinformación | Tiempo promedio de neutralización | < 45 | Minutos |
| **IAAE** | Índice de Audiencia y Alcance Efectivo | `(NE / NT) * 100` | >= 75.0 | % |
| **IVI** | Índice de Vulnerabilidad Informativa | `(1 - (RT / RM)) * 100` | < 25.0 | % |

---

## 2. Variables de Control Estándar y Periodicidad de Captura

| Campo | Tipo de Dato | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `semanaEpidemiologica` | Entero (1..53) | Sí (Semanal) | Semana del calendario oficial epidemiológico / administrativo. |
| `fechaReferencia` | Fecha ISO / AAAA-MM | Sí (Diaria/Mensual) | Día de la captura diaria (`AAAA-MM-DD`) o mes de la captura mensual directa (`AAAA-MM`). |
| `fechaReporte` | Fecha ISO-8601 | Sí | Fecha de emisión formal del corte. |
| `enteAdscrito` | Texto (Enum) | Sí | Sigla oficial del Ente emisor (VTV, REDTV, CONATEL, etc.). |
| `responsableCarga` | Texto | Sí | Nombre y cargo del funcionario que valida la captura técnica. |
| `estadoCorte` | Enum | Sí | `BORRADOR`, `EN_REVISION`, `OBSERVADO`, `CORREGIDO`, `APROBADO`. |
| `idempotencyKey` | Hash / UUID | Sí | Token único para evitar sobreescritura accidental. |

### 2.1 Ventanas de Captura por Periodicidad

| Periodicidad | Ventana (America/Caracas) | Persistencia | Aprobación |
| :--- | :--- | :--- | :--- |
| **Diaria** | Todos los días, solo la fecha en curso, hasta 23:59 | `registros_captura_periodica` | RACI ente (operador captura / coordinador aprueba) |
| **Semanal** | Únicamente los viernes hasta 23:59 | `registros_captura` + `cortes_semanales` | RACI ente y cierre de corte |
| **Mensual directa** | Último viernes del mes hasta 23:59 | `registros_captura_periodica` | RACI ente |
| **Mensual consolidada** | Último viernes del mes; vista derivada de solo lectura | `consolidados_mensuales` + `consolidado_fuentes` | Coordinador del ente genera/aprueba instantánea |

Los métodos de consolidación mensual son `PROMEDIO`, `SUMA`, `ULTIMO_VALOR`,
`MAXIMO`, `MINIMO` y `DIRECTO` (indicadores de captura mensual directa). El
consolidado se genera aunque falten fuentes, registrando advertencias por
semanas o días sin captura aprobada y por indicadores sin datos.

---

## 3. Catálogo de Fórmulas SCIC Representativas

| Código | Denominación Técnica | Variables Involucradas | Algoritmo de Evaluación |
| :--- | :--- | :--- | :--- |
| **IAAE** | Alcance de Emisiones | `NE`: Emisiones efectivas<br>`NT`: Emisiones totales programadas | `(NE / NT) * 100` |
| **TECP** | Cobertura de Prensa | `MA`: Municipios alcanzados<br>`MC`: Municipios censados | `(MA / MC) * 100` |
| **RCVE** | Cobertura de Voz del Estado | `EE`: Estaciones operativas<br>`ES`: Estaciones asignadas | `(EE / ES) * 100` |
| **CAFM** | Cobertura Espectral FM | `FI`: Frecuencias inspeccionadas<br>`FT`: Frecuencias totales | `(FI / FT) * 100` |
| **ODNP** | Desviación Noticiosa de Prensa | `T_dif`: Tiempo de difusión<br>`T_rec`: Tiempo de recepción | `Math.max(0, T_dif - T_rec)` |
| **CPMS** | Cumplimiento en Redes | `CS`: Contenidos subidos<br>`CT`: Contenidos planificados | `(CS / CT) * 100` |
