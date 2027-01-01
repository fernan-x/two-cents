import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { WEB_CLIENT_HEADER } from '@two-cents/shared/contracts';
import type { Request } from 'express';
import { WEB_SETTINGS, type WebSettings } from '../application/ports';
import { DomainError } from '../domain/domain-error';

const WEB_ONLY = 'auth:webOnly';

/** Marks a route that only browsers use: the web header is then required. */
export const WebOnly = () => SetMetadata(WEB_ONLY, true);

export const isWebClient = (req: Request): boolean =>
  req.headers[WEB_CLIENT_HEADER.toLowerCase()] === 'web';

/**
 * Routes that set or read the session cookie refuse requests forged by other sites (spec 007 FR-031):
 * the header cannot be sent cross-site without our permission, and the origin must be the web app's.
 * Requests without the header are phones; they never see the cookie.
 */
@Injectable()
export class WebOriginGuard implements CanActivate {
  constructor(
    @Inject(WEB_SETTINGS) private readonly web: WebSettings,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!isWebClient(req)) {
      const webOnly = this.reflector.getAllAndOverride<boolean>(WEB_ONLY, [
        context.getHandler(),
        context.getClass(),
      ]);
      if (webOnly) throw new DomainError('ORIGIN_NOT_ALLOWED');
      return true;
    }
    if (!req.headers.origin || !this.web.origins.includes(req.headers.origin))
      throw new DomainError('ORIGIN_NOT_ALLOWED');
    return true;
  }
}
