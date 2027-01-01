import {
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { WebRefreshResponse } from '@two-cents/shared/contracts';
import type { Request, Response } from 'express';
import { DomainError } from '../../../shared-kernel/domain/domain-error';
import {
  WEB_SETTINGS,
  type WebSettings,
} from '../../../shared-kernel/application/ports';
import {
  WebOnly,
  WebOriginGuard,
} from '../../../shared-kernel/presentation/web-origin.guard';
import {
  LogOutWithRefreshToken,
  RefreshSession,
} from '../../application/use-cases/sessions';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';

/** Session routes of the web app (specs/007-web-app/contracts/rest-api.md). The only readers of the cookie. */
@Controller('auth/web')
@WebOnly()
@UseGuards(WebOriginGuard)
export class WebSessionController {
  constructor(
    private readonly refreshSession: RefreshSession,
    private readonly logOut: LogOutWithRefreshToken,
    @Inject(WEB_SETTINGS) private readonly web: WebSettings,
  ) {}

  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<WebRefreshResponse> {
    const token = readRefreshCookie(req, this.web.secureCookies);
    if (!token) throw new DomainError('UNAUTHENTICATED');
    try {
      const { tokens } = await this.refreshSession.execute(token);
      const { refreshToken, ...rest } = tokens;
      setRefreshCookie(res, this.web.secureCookies, refreshToken);
      return { tokens: rest };
    } catch (error) {
      if (error instanceof DomainError && error.code === 'SESSION_ENDED')
        clearRefreshCookie(res, this.web.secureCookies);
      throw error;
    }
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const token = readRefreshCookie(req, this.web.secureCookies);
    if (token) await this.logOut.execute(token);
    clearRefreshCookie(res, this.web.secureCookies);
  }
}
