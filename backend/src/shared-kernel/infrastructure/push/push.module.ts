import { Global, Module } from '@nestjs/common';
import { PUSH_SENDER } from '../../application/ports';
import { ExpoPushSender } from './expo-push-sender';
import { PushSenderByDevice } from './push-sender-by-device';
import { WebPushSender } from './web-push-sender';

/** Push notifications for every context. Tests override PUSH_SENDER with an in-memory sender. */
@Global()
@Module({
  providers: [
    ExpoPushSender,
    WebPushSender,
    PushSenderByDevice,
    { provide: PUSH_SENDER, useExisting: PushSenderByDevice },
  ],
  exports: [PUSH_SENDER],
})
export class PushModule {}
