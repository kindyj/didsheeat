import type { HealthReply } from '@didsheeat/shared';
import { Router } from 'express';

import type { Ports } from '../ports/index.ts';

interface HealthOptions extends Pick<Ports, 'database' | 'clock'> {
  isBackupRecent: () => boolean;
}

export function healthRoutes({ database, clock, isBackupRecent }: HealthOptions): Router {
  const router = Router();

  router.get('/health', (_request, response) => {
    database.get('SELECT 1');
    const reply: HealthReply = {
      status: 'ok',
      checked_at: clock.now().toISOString(),
      is_backup_recent: isBackupRecent(),
    };
    response.json(reply);
  });

  return router;
}
