import { Inject, Injectable } from '@nestjs/common';
import {
  CLOCK,
  type Clock,
  ID_GENERATOR,
  type IdGenerator,
} from '../../../shared-kernel/application/ports';
import type { PushTarget } from '../../../shared-kernel/domain/push-target';
import type { AuthContext } from '../../../identity/application/services/authenticator';
import {
  PUSH_DEVICE_REPOSITORY,
  type PushDeviceRepository,
} from '../../domain/ports/repositories';
import { browserTarget } from '../../domain/value-objects/browser-target';

/** Phone or browser of the current session (002 R8, 007 R12). It dies with the session. */
@Injectable()
export class RegisterPushDevice {
  constructor(
    @Inject(PUSH_DEVICE_REPOSITORY)
    private readonly devices: PushDeviceRepository,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(
    auth: AuthContext,
    input: {
      target: PushTarget;
      platform: 'ios' | 'android' | 'web';
      timeZone?: string;
    },
  ): Promise<void> {
    await this.devices.upsertForSession({
      id: this.ids.next(),
      userId: auth.userId,
      sessionId: auth.sessionId,
      target:
        typeof input.target === 'string'
          ? input.target
          : browserTarget(input.target),
      platform: input.platform,
      timeZone: input.timeZone ?? null,
      updatedAt: this.clock.now(),
    });
  }
}

@Injectable()
export class UnregisterPushDevice {
  constructor(
    @Inject(PUSH_DEVICE_REPOSITORY)
    private readonly devices: PushDeviceRepository,
  ) {}

  execute(auth: AuthContext): Promise<void> {
    return this.devices.deleteForSession(auth.sessionId);
  }
}
