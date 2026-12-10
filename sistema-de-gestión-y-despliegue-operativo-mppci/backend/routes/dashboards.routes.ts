import { Router } from 'express';
import { DashboardsService } from '../services/dashboardsService';
import {
  requireExactRole,
  requireModulePermission,
  AuthenticatedRequest
} from '../middleware/authMiddleware';

export const dashboardsRouter = Router();

// Sincronización Central
dashboardsRouter.post('/dashboards/sync', (req, res) => {
  try {
    const { report, criticalTowers, opinionAlerts } = req.body;
    if (!report) {
      return res.status(400).json({ success: false, error: 'Reporte requerido para sincronización' });
    }
    const result = DashboardsService.syncDashboards(report, criticalTowers, opinionAlerts);
    res.json(result);
  } catch (error: any) {
    console.error('Error en sync de dashboards:', error);
    res.status(500).json({ success: false, error: 'No fue posible sincronizar los tableros.' });
  }
});

// Ciberdefensa
dashboardsRouter.get(
  '/dashboards/ciberdefensa',
  requireModulePermission('DASHBOARD_CIBERDEFENSA'),
  (_req, res) => {
    res.json(DashboardsService.getCiberdefensa());
  }
);

dashboardsRouter.post(
  '/dashboards/ciberdefensa/amenaza',
  requireModulePermission('DASHBOARD_CIBERDEFENSA'),
  (req, res) => {
    const amenaza = DashboardsService.registrarAmenaza(req.body);
    res.json({
      success: true,
      amenaza,
      mensaje: `Amenaza ${amenaza.id} registrada por la sala de monitoreo.`
    });
  }
);

dashboardsRouter.post(
  '/dashboards/ciberdefensa/aprobar-contranarrativa',
  requireModulePermission('DASHBOARD_CIBERDEFENSA'),
  (req: AuthenticatedRequest, res) => {
    const { amenazaId, contranarrativa } = req.body;
    const aprobadorNombre = `${req.user?.nombre || ''} ${req.user?.apellido || ''}`.trim();
    const cargo = req.user?.rolSistema || 'Rol autorizado';
    const result = DashboardsService.aprobarContranarrativa(
      amenazaId,
      contranarrativa,
      aprobadorNombre,
      cargo
    );
    if (!result) {
      return res.status(404).json({ success: false, error: 'Amenaza no encontrada' });
    }
    res.json(result);
  }
);

dashboardsRouter.post(
  '/dashboards/ciberdefensa/neutralizar',
  requireModulePermission('DASHBOARD_CIBERDEFENSA'),
  (req, res) => {
    const { amenazaId } = req.body;
    const result = DashboardsService.neutralizarAmenaza(amenazaId);
    res.json(result);
  }
);

// NOC
dashboardsRouter.get(
  '/dashboards/noc',
  requireModulePermission('DASHBOARD_NOC'),
  (_req, res) => {
    res.json(DashboardsService.getNoc());
  }
);

dashboardsRouter.post(
  '/dashboards/noc/incidencia',
  requireModulePermission('DASHBOARD_NOC'),
  (req, res) => {
    const result = DashboardsService.reportarIncidenciaNoc(req.body);
    res.json(result);
  }
);

// Digital
dashboardsRouter.get(
  '/dashboards/digital',
  requireModulePermission('DASHBOARD_DIGITAL'),
  (_req, res) => {
    res.json(DashboardsService.getDigital());
  }
);

// Medios
dashboardsRouter.get(
  '/dashboards/medios',
  requireModulePermission('DASHBOARD_OPERATIVIDAD'),
  (_req, res) => {
    res.json(DashboardsService.getMedios());
  }
);

dashboardsRouter.post(
  '/dashboards/medios/registrar-produccion',
  requireModulePermission('DASHBOARD_OPERATIVIDAD'),
  (req, res) => {
    const { tipo, cantidad, enteEmisor } = req.body;
    const result = DashboardsService.registrarProduccionMedios(tipo, cantidad, enteEmisor);
    res.json({
      success: true,
      item: result.item,
      totalHoy: result.totalHoy,
      mensaje: `Producción de ${result.item?.etiqueta || tipo} actualizada exitosamente.`
    });
  }
);

// C-Level
dashboardsRouter.get(
  '/dashboards/c-level',
  requireModulePermission('DASHBOARD_EXECUTIVE_CLEVEL'),
  (_req, res) => {
    res.json(DashboardsService.getCLevel());
  }
);

dashboardsRouter.post(
  '/dashboards/c-level/refrendo-ministerial',
  requireModulePermission('DASHBOARD_EXECUTIVE_CLEVEL'),
  requireExactRole('MINISTRO'),
  (req: AuthenticatedRequest, res) => {
    const { observaciones } = req.body;

    // El firmante se deriva de la sesión verificada, nunca del cuerpo HTTP.
    const result = DashboardsService.refrendoMinisterial({
      firmanteId: req.user?.sub,
      ministroNombre: `${req.user?.nombre || ''} ${req.user?.apellido || ''}`.trim(),
      cedula: req.user?.cedula || '',
      cargo: req.user?.rolSistema === 'MINISTRO'
        ? 'Ministro del Poder Popular para la Comunicación e Información'
        : 'Máxima Autoridad / Super Administrador',
      observaciones
    });

    res.json(result);
  }
);

dashboardsRouter.get(
  '/dashboards/c-level/sellos-historicos',
  requireModulePermission('DASHBOARD_EXECUTIVE_CLEVEL'),
  (_req, res) => {
    res.json(DashboardsService.getSellosHistoricos());
  }
);
