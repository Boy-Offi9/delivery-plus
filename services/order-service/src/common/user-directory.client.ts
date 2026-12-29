import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { SystemTokenService } from './system-token.service';

const LOOKUP_TIMEOUT_MS = 3000;

export interface UserLookupResult {
  userIds: string[] | null;
}

/**
 * #217 (owner decision 2026-11-27): resolves a customer phone or email to user ids through
 * user-service's internal lookup (SYSTEM token, ADR 001). The phone or email travels in the
 * POST body of an internal route, never in a URL; on the way back only user ids cross.
 * When user-service does not answer, the result is null and the search reports the slice
 * unavailable instead of quietly claiming "no orders".
 */
@Injectable()
export class UserDirectoryClient {
  private readonly logger = new Logger(UserDirectoryClient.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly systemToken: SystemTokenService,
  ) {}

  /**
   * @param search the already-normalised contact: an E.164 phone or a lowercased email.
   * The values are sent, never logged; the failure log carries only the status and the path.
   */
  async lookupByContact(search: { phone?: string; email?: string }): Promise<string[] | null> {
    const url = `${this.config.userServiceUrl}/internal/users/lookup`;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: await this.systemToken.mint(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ phone: search.phone, email: search.email }),
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(`user.lookup_failed status=${response.status} path=${new URL(url).pathname}`);
        return null;
      }
      const body = (await response.json()) as { userIds?: string[] };
      return body.userIds ?? [];
    } catch (error) {
      this.logger.warn(
        `user.lookup_failed ${error instanceof Error ? error.name : 'error'} path=${new URL(url).pathname}`,
      );
      return null;
    }
  }
}
