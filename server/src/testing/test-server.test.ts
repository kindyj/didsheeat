import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { test } from 'node:test';

import express from 'express';

import {
  fetchFromThisMachine,
  listenWhereFetchReaches,
  PORTS_FETCH_REFUSES,
} from './test-server.ts';

test('fetch refuses each port on the list', async () => {
  for (const port of PORTS_FETCH_REFUSES) {
    await assert.rejects(fetchFromThisMachine(port, '/'), (error: Error) => {
      assert.match(String(error.cause), /bad port/);
      return true;
    });
  }
});

test('a test server given a port that fetch refuses moves to one it can reach', async (t) => {
  const app = express().get('/', (_request, response) => {
    response.send('reached');
  });
  const given: Server[] = [];
  const listen = () => {
    const server = app.listen(0, '127.0.0.1');
    // Listening on a refused port fails when something else holds it, so the first server only
    // says that it was given one.
    if (given.length === 0) {
      server.address = () => ({ address: '127.0.0.1', family: 'IPv4', port: 10080 });
    }
    given.push(server);
    return server;
  };

  const { server, port } = await listenWhereFetchReaches(listen);
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });

  assert.equal(given.length, 2);
  assert.equal(given[0]?.listening, false);
  assert.equal(await (await fetchFromThisMachine(port, '/')).text(), 'reached');
});
