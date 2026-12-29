import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { EgyptianMobile } from '@food-delivery/shared';

/**
 * #217 (owner decision 2026-11-27): the customer's phone or email arrives in the JSON body,
 * never in the URL, so it cannot land in gateway or service access logs. Exact match only,
 * after normalisation: the phone to E.164 (the shared Egyptian-mobile normaliser, static
 * validation message so the raw value never reaches a log), the email lowercased and trimmed.
 * No prefix or fuzzy search over personal data (ADR 002).
 */
export class AdminOrderSearchDto {
  @ApiPropertyOptional({
    description:
      'The customer phone, in any of the accepted Egyptian mobile forms; normalised to E.164 before the exact-match lookup.',
    example: '01012345678',
  })
  @ValidateIf((o) => !o.email)
  @IsOptional()
  @EgyptianMobile()
  phone?: string;

  @ApiPropertyOptional({
    description: 'The customer email; lowercased and trimmed before the exact-match lookup.',
    example: 'customer@example.com',
  })
  @ValidateIf((o) => !o.phone)
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Enter a valid email address.' })
  email?: string;

  @ApiPropertyOptional({
    description: 'Page number to fetch, starting at 1.',
    minimum: 1,
    default: 1,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({
    description: 'Maximum number of orders to return in the page (capped at 100).',
    minimum: 1,
    maximum: 100,
    default: 20,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @ApiPropertyOptional({
    enum: ['createdAt:asc', 'createdAt:desc'],
    default: 'createdAt:desc',
    description: 'Sort order of the results.',
  })
  @IsOptional()
  @IsIn(['createdAt:asc', 'createdAt:desc'])
  sort: 'createdAt:asc' | 'createdAt:desc' = 'createdAt:desc';
}
