import { Body, Controller, ForbiddenException, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsEmail, IsOptional, ValidateIf } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard, UserRole, normalizeEgyptianMobile } from '@food-delivery/shared';
import { ProfilesRepository } from '../repositories/profiles.repository';

/** The service allowed to resolve a contact to user ids (#217 order search). */
export const CONTACT_LOOKUP_CALLERS = ['system:order-service'];

export class ContactLookupDto {
  /** Already normalised to E.164 by order-service; re-normalised defensively before the match. */
  @ValidateIf((o) => !o.email)
  @IsOptional()
  phone?: string;

  /** Lowercased and trimmed by order-service; re-normalised defensively before the match. */
  @ValidateIf((o) => !o.phone)
  @IsOptional()
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email?: string;
}

/**
 * Internal only: resolve a customer phone or email to user ids for the staff order search
 * (#217, owner decision 2026-11-27). Exact match only, after normalisation; the phone must
 * be a verified one. Nothing about the contact is logged on this path.
 */
@ApiExcludeController()
@Controller('internal/users')
export class InternalUsersLookupController {
  constructor(private readonly profiles: ProfilesRepository) {}

  @Post('lookup')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.SYSTEM)
  @HttpCode(HttpStatus.OK)
  async lookup(@Body() dto: ContactLookupDto, @Req() request: { user?: { sub?: string } }): Promise<{ userIds: string[] }> {
    if (!CONTACT_LOOKUP_CALLERS.includes(request.user?.sub ?? '')) {
      throw new ForbiddenException('Not allowed to look up contacts');
    }
    const phone = normalizeEgyptianMobile(dto.phone);
    const email = typeof dto.email === 'string' ? dto.email.trim().toLowerCase() : undefined;
    const profile = phone
      ? await this.profiles.findByVerifiedPhone(phone)
      : email
        ? await this.profiles.findByEmail(email)
        : null;
    return { userIds: profile ? [profile.id] : [] };
  }
}
