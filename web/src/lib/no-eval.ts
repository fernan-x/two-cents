import { z } from 'zod';

/** Zod builds faster checks with `new Function`, which our security policy forbids. Import it first. */
z.config({ jitless: true });
