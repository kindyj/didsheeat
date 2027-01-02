import express, { type ErrorRequestHandler, type Express } from 'express';

import type { AfterAnswer } from './after-answer.ts';
import { attemptCounter } from './auth/index.ts';
import { authRoutes } from './auth/routes.ts';
import { babyRoutes } from './babies/routes.ts';
import { diaperRoutes } from './diapers/routes.ts';
import { feedingRoutes } from './feedings/routes.ts';
import { healthRoutes } from './health/routes.ts';
import { householdRoutes } from './households/routes.ts';
import { originCheck, type OriginSettings } from './origin-check.ts';
import type { Ports } from './ports/index.ts';
import { pumpingRoutes } from './pumpings/routes.ts';
import { ReplyError } from './reply-error.ts';
import { responseHeaders } from './response-headers.ts';
import { stashRoutes } from './stash/routes.ts';
import { readPage, webExportRoutes } from './web-export.ts';
import { weighInRoutes } from './weigh-ins/routes.ts';

interface AppOptions {
  ports: Ports;
  /** The folder holding the client's web export. Its page is read once, here. */
  web_dir: string;
  /** Where people open the site, with no slash at the end. Links in mail start with it. */
  public_url: string;
  /** The header holding the visitor's address. Without one it is the connection's. */
  visitor_header?: string | undefined;
  /** What a request must carry to be answered. Undefined leaves the check off. */
  origin_check: OriginSettings | undefined;
  log_error: (error: unknown) => void;
  /** Given to the shutdown too, which waits for it. */
  after_answer: AfterAnswer;
  /** Whether a backup of the database is known to have succeeded within two days. */
  isBackupRecent: () => boolean;
}

export function createApp({
  ports,
  web_dir,
  public_url,
  visitor_header,
  origin_check,
  log_error,
  after_answer,
  isBackupRecent,
}: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  const page = readPage(web_dir);
  // First, so that whatever answers below, a refusal or an error too, carries them.
  app.use(responseHeaders({ page, public_url }));
  // Before all the rest, so that for a refused request no body is read and no attempt counted.
  const { checkOrigin, countWouldRefuse } = originCheck(origin_check);
  app.use(checkOrigin);

  const countAttempt = attemptCounter({ clock: ports.clock, visitor_header });
  // Before the routes, so that a refusal or an error from any of them carries it too.
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json());
  app.use('/api', healthRoutes({ ...ports, isBackupRecent, countWouldRefuse }));
  app.use('/api', authRoutes({ ...ports, public_url, countAttempt, log_error, after_answer }));
  app.use('/api', householdRoutes({ ...ports, public_url, countAttempt }));
  app.use('/api', babyRoutes(ports));
  app.use('/api', feedingRoutes(ports));
  app.use('/api', diaperRoutes(ports));
  app.use('/api', pumpingRoutes(ports));
  app.use('/api', weighInRoutes(ports));
  app.use('/api', stashRoutes(ports));
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found.' });
  });

  app.use(webExportRoutes({ web_dir, page }));
  // Express's own answer to what nothing took would bring a policy of its own.
  app.use(() => {
    throw new ReplyError(404, 'Not found.');
  });

  app.use(replyToError(log_error));
  return app;
}

/** Express finds an error handler by its four parameters, and its own one shows the stack. */
function replyToError(log_error: AppOptions['log_error']): ErrorRequestHandler {
  return (error: unknown, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (error instanceof ReplyError) {
      const { status, message, retry_after_secs } = error;
      if (retry_after_secs !== undefined) response.set('Retry-After', String(retry_after_secs));
      response.status(status).json({ error: message });
      return;
    }
    const status = clientErrorStatus(error);
    if (status === undefined) log_error(error);
    response
      .status(status ?? 500)
      .json({ error: status === 404 ? 'Not found.' : 'Something went wrong. Try again.' });
  };
}

/** The 4xx express puts on an error the request caused, such as a malformed path. */
function clientErrorStatus(error: unknown): number | undefined {
  if (!(error instanceof Error) || !('status' in error)) return undefined;
  const { status } = error;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : undefined;
}
