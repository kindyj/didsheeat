import type { HealthReply } from '@didsheeat/shared';
import { Router } from 'express';

import type { Ports } from '../ports/index.ts';

interface HealthOptions extends Pick<Ports, 'database' | 'clock'> {
  isBackupRecent: () => boolean;
  /** The origin check's count, while it only reports. */
  countWouldRefuse: () => number | undefined;
}

export function healthRoutes({
  database,
  clock,
  isBackupRecent,
  countWouldRefuse,
}: HealthOptions): Router {
  const router = Router();

  router.get('/health', (_request, response) => {
    database.get('SELECT 1');
    const reply: HealthReply = {
      status: 'ok',
      checked_at: clock.now().toISOString(),
      is_backup_recent: isBackupRecent(),
      requests_origin_check_would_refuse: countWouldRefuse(),
    };
    response.json(reply);
  });

  return router;
}
