import { Global, Module } from '@nestjs/common';
import { WEB_SETTINGS, type WebSettings } from '../../application/ports';
import { ENV, type Env, loadEnv } from './env';

@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => loadEnv() },
    {
      provide: WEB_SETTINGS,
      inject: [ENV],
      useFactory: (env: Env): WebSettings => ({
        origins: env.WEB_ORIGIN.split(',')
          .map((o) => o.trim().replace(/\/+$/, ''))
          .filter(Boolean),
        secureCookies: env.NODE_ENV === 'production',
        pushPublicKey: env.VAPID_PUBLIC_KEY || null,
      }),
    },
  ],
  exports: [ENV, WEB_SETTINGS],
})
export class EnvModule {}
