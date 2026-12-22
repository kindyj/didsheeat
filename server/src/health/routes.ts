import type { HealthReply } from '@didsheeat/shared';
import { Router } from 'express';

import type { Ports } from '../ports/index.ts';

export function healthRoutes({ database, clock }: Pick<Ports, 'database' | 'clock'>): Router {
  const router = Router();

  router.get('/health', (_request, response) => {
    database.get('SELECT 1');
    const reply: HealthReply = { status: 'ok', checked_at: clock.now().toISOString() };
    response.json(reply);
  });

  return router;
}
