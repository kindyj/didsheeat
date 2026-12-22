// Express ships no types. This declares the part of it the server uses.
declare module 'express' {
  import type { Server } from 'node:http';

  export interface Request {
    readonly path: string;
  }

  export interface Response {
    readonly headersSent: boolean;
    status(code: number): this;
    json(body: unknown): this;
    type(content_type: string): this;
    send(body: string): this;
  }

  export type NextFunction = (error?: unknown) => void;
  export type RequestHandler = (request: Request, response: Response, next: NextFunction) => void;
  export type ErrorRequestHandler = (
    error: unknown,
    request: Request,
    response: Response,
    next: NextFunction,
  ) => void;

  export interface Router extends RequestHandler {
    get(path: string, ...handlers: RequestHandler[]): this;
    use(...handlers: (RequestHandler | ErrorRequestHandler)[]): this;
    use(path: string, ...handlers: RequestHandler[]): this;
  }

  export interface Express extends Router {
    disable(setting: string): this;
    listen(port: number, host: string, callback?: (error?: Error) => void): Server;
  }

  export function Router(): Router;

  interface CreateExpress {
    (): Express;
    static(root: string, options?: { index?: boolean }): RequestHandler;
  }
  const express: CreateExpress;
  export default express;
}
