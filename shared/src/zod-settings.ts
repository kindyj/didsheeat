import { z } from 'zod';

// Otherwise zod tries to write its checks as code, which the website's Content-Security-Policy
// refuses. A schema reads this as it is made, so `index.ts` imports this file before any other.
z.config({ jitless: true });
