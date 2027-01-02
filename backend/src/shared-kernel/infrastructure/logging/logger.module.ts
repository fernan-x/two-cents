import { Module } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';
import { ENV, type Env } from '../config/env';

/** Paths that must never reach the logs (constitution Principle III). */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.body',
  '*.password',
  '*.newPassword',
  '*.token',
  '*.refreshToken',
  '*.accessToken',
  '*.identityToken',
  '*.idToken',
  '*.authorizationCode',
  '*.reauthToken',
  '*.linkToken',
  '*.email',
];

/**
 * An error without what a member typed: the message, parameters and details of a database error hold
 * the values of the row. Its code, table and constraint are enough to find the fault.
 */
export function loggedError(error: unknown): unknown {
  // `pino-http` passes its own copy of the error, which keeps the original in `raw`.
  const e = (error as { raw?: unknown } | null)?.raw ?? error;
  if (!(e instanceof Error)) return error;
  const cause = e.cause instanceof Error ? e.cause : undefined;
  const fromDatabase = [e, cause].find((x) => x && 'severity' in x);
  const hidden = !!fromDatabase || 'params' in e;
  const { code, table, constraint } = (fromDatabase ?? e) as {
    code?: string;
    table?: string;
    constraint?: string;
  };
  return {
    type: e.constructor.name,
    message: hidden
      ? 'database error'
      : // A mail server quotes the address it refuses.
        e.message.replace(/[^\s<>"]+@[^\s<>"]+/g, '[redacted]'),
    code,
    table,
    constraint,
    // The first lines of a stack repeat the message.
    stack: e.stack
      ?.split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
    ...(cause && !hidden ? { cause: loggedError(cause) } : {}),
  };
}

/** What is written for each request, and how. Also used by the privacy test, with its own output. */
export const requestLog = (level: string) => ({
  level,
  redact: { paths: REDACTED_PATHS, censor: '[redacted]' },
  // URLs of email-link routes carry no token (tokens go in bodies), but strip query strings anyway.
  serializers: {
    req: (req: { method: string; url: string }) => ({
      method: req.method,
      url: req.url.split('?')[0],
    }),
    // Not the headers: `Set-Cookie` holds the session of a browser.
    res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    err: loggedError,
  },
});

@Module({
  imports: [
    PinoLoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: requestLog(
          env.NODE_ENV === 'test'
            ? 'silent'
            : env.NODE_ENV === 'production'
              ? 'info'
              : 'debug',
        ),
      }),
    }),
  ],
})
export class LoggerModule {}
