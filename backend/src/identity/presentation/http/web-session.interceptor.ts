import {
  applyDecorators,
  type CallHandler,
  type ExecutionContext,
  Inject,
  Injectable,
  type NestInterceptor,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import type { AuthResult, WebAuthResult } from '@two-cents/shared/contracts';
import type { Request, Response } from 'express';
import { map, type Observable } from 'rxjs';
import {
  WEB_SETTINGS,
  type WebSettings,
} from '../../../shared-kernel/application/ports';
import {
  isWebClient,
  WebOriginGuard,
} from '../../../shared-kernel/presentation/web-origin.guard';
import { setRefreshCookie } from './refresh-cookie';

/** For browsers, moves the refresh token of a sign-in answer from the body to the cookie. */
@Injectable()
export class WebSessionInterceptor implements NestInterceptor<
  AuthResult,
  AuthResult | WebAuthResult
> {
  constructor(@Inject(WEB_SETTINGS) private readonly web: WebSettings) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<AuthResult>,
  ): Observable<AuthResult | WebAuthResult> {
    const http = context.switchToHttp();
    if (!isWebClient(http.getRequest<Request>())) return next.handle();
    return next.handle().pipe(
      map((result) => {
        const { refreshToken, ...tokens } = result.tokens;
        setRefreshCookie(
          http.getResponse<Response>(),
          this.web.secureCookies,
          refreshToken,
        );
        return { ...result, tokens };
      }),
    );
  }
}

/** A sign-in route usable by phones (tokens in the body) and browsers (cookie). */
export const WebSession = () =>
  applyDecorators(
    UseGuards(WebOriginGuard),
    UseInterceptors(WebSessionInterceptor),
  );
