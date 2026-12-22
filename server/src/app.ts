import express, { type ErrorRequestHandler, type Express } from 'express';

import { healthRoutes } from './health/routes.ts';
import type { Ports } from './ports/index.ts';

interface AppOptions {
  ports: Ports;
  /** The folder holding the client's web export. */
  web_dir: string;
  log_error: (error: unknown) => void;
}

export function createApp({ ports, web_dir, log_error }: AppOptions): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', healthRoutes(ports));
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found.' });
  });

  app.use(express.static(web_dir, { index: false }));
  // The export is a single page that reads the path itself. `root` keeps express
  // from refusing the file when a folder above web_dir starts with a dot.
  app.get('/{*path}', (_request, response) => {
    response.sendFile('index.html', { root: web_dir });
  });

  app.use(replyToError(log_error));
  return app;
}

/** Express finds an error handler by its four parameters, and its own one shows the stack. */
function replyToError(log_error: AppOptions['log_error']): ErrorRequestHandler {
  return (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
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
