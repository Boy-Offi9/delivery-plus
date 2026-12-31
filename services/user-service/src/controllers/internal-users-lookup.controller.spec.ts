import 'reflect-metadata';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, UserRole } from '@food-delivery/shared';
import { InternalUsersLookupController } from './internal-users-lookup.controller';

describe('InternalUsersLookupController (#217 order search)', () => {
  const profiles = {
    findByVerifiedPhone: jest.fn(),
    findByEmail: jest.fn(),
  };
  const controller = new InternalUsersLookupController(profiles as never);

  afterEach(() => jest.clearAllMocks());

  it('is SYSTEM-only', () => {
    expect(new Reflector().get(ROLES_KEY, InternalUsersLookupController.prototype.lookup)).toEqual([UserRole.SYSTEM]);
  });

  it('refuses callers other than order-service', async () => {
    await expect(controller.lookup({ phone: '+201012345678' }, { user: { sub: 'system:driver-service' } })).rejects.toThrow(
      'Not allowed to look up contacts',
    );
    await expect(controller.lookup({ phone: '+201012345678' }, { user: { sub: 'system:user-service' } })).rejects.toThrow(
      'Not allowed to look up contacts',
    );
  });

  it('resolves a verified phone to one user id', async () => {
    profiles.findByVerifiedPhone.mockResolvedValueOnce({ id: 'user-1' });
    await expect(controller.lookup({ phone: '+201012345678' }, { user: { sub: 'system:order-service' } })).resolves.toEqual({
      userIds: ['user-1'],
    });
    expect(profiles.findByVerifiedPhone).toHaveBeenCalledWith('+201012345678');
    expect(profiles.findByEmail).not.toHaveBeenCalled();
  });

  it('resolves an email case-insensitively and trimmed', async () => {
    profiles.findByEmail.mockResolvedValueOnce({ id: 'user-2' });
    await expect(controller.lookup({ email: '  Customer@Example.COM ' }, { user: { sub: 'system:order-service' } })).resolves.toEqual({
      userIds: ['user-2'],
    });
    expect(profiles.findByEmail).toHaveBeenCalledWith('customer@example.com');
    expect(profiles.findByVerifiedPhone).not.toHaveBeenCalled();
  });

  it('returns an empty list for an unknown or ambiguous contact', async () => {
    profiles.findByEmail.mockResolvedValueOnce(null);
    await expect(controller.lookup({ email: 'nobody@example.com' }, { user: { sub: 'system:order-service' } })).resolves.toEqual({
      userIds: [],
    });
    profiles.findByVerifiedPhone.mockResolvedValueOnce(null);
    await expect(controller.lookup({ phone: '+201999999999' }, { user: { sub: 'system:order-service' } })).resolves.toEqual({
      userIds: [],
    });
  });

  it('normalises a locally-formed phone defensively before the match', async () => {
    profiles.findByVerifiedPhone.mockResolvedValueOnce({ id: 'user-3' });
    await controller.lookup({ phone: '01012345678' }, { user: { sub: 'system:order-service' } });
    expect(profiles.findByVerifiedPhone).toHaveBeenCalledWith('+201012345678');
  });

  it('rejects a body with neither a phone nor an email', async () => {
    await expect(controller.lookup({}, { user: { sub: 'system:order-service' } })).resolves.toEqual({ userIds: [] });
    expect(profiles.findByVerifiedPhone).not.toHaveBeenCalled();
    expect(profiles.findByEmail).not.toHaveBeenCalled();
  });
});
