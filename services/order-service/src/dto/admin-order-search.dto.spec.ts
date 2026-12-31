import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { AdminOrderSearchDto } from './admin-order-search.dto';

/** Runs a search body through the same ValidationPipe options as main.ts. */
describe('AdminOrderSearchDto at the request boundary (#217)', () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  const validate = (body: unknown) =>
    pipe.transform(body, { type: 'body', metatype: AdminOrderSearchDto }) as Promise<AdminOrderSearchDto>;

  it('normalises a locally-formed phone to E.164 and defaults the page', async () => {
    const dto = await validate({ phone: '01012345678' });
    expect(dto.phone).toBe('+201012345678');
    expect(dto).toMatchObject({ page: 1, limit: 20, sort: 'createdAt:desc' });
  });

  it('lowercases and trims the email', async () => {
    const dto = await validate({ email: '  Customer@Example.COM ' });
    expect(dto.email).toBe('customer@example.com');
    expect(dto.phone).toBeUndefined();
  });

  it.each([
    ['an impossible phone', { phone: '12345' }],
    ['a non-email email', { email: 'not-an-email' }],
    ['a zero page', { phone: '01012345678', page: 0 }],
    ['a limit over the cap', { phone: '01012345678', limit: 101 }],
  ])('rejects %s with 400', async (_label, body) => {
    await expect(validate(body)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an impossible phone with a static message, never echoing the value', async () => {
    // The exception filter logs rejection messages, so the raw contact value must not be
    // part of any validation message on this path (#217 owner decision).
    const error = await validate({ phone: '99999' }).catch((e) => e);
    expect(error).toBeInstanceOf(BadRequestException);
    const response = error.getResponse() as { message?: string | string[] };
    const messages = Array.isArray(response.message) ? response.message : [response.message ?? ''];
    for (const message of messages) {
      expect(message).not.toContain('99999');
    }
  });
});
