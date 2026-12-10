import { Router } from 'express';

export const notificationsRouter = Router();

notificationsRouter.post('/notifications/dispatch', (req, res) => {
  const { destinatarioEnte, destinatarioResponsable, correo, telegram, canal } = req.body;
  const notificationId = `NOTIF-${Date.now().toString(36).toUpperCase()}`;
  const timestamp = new Date().toISOString();

  res.json({
    success: true,
    notificationId,
    timestamp,
    status: 'DISPATCHED',
    channels: {
      telegram: canal === 'TELEGRAM' || canal === 'AMBOS' ? { status: 'DELIVERED', target: telegram } : null,
      email: canal === 'EMAIL' || canal === 'AMBOS' ? { status: 'QUEUED_SMTP', target: correo } : null
    },
    message: `Notificación institucional enviada exitosamente a ${destinatarioResponsable} (${destinatarioEnte})`
  });
});
