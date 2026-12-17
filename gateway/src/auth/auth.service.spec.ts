import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const config = {
    get: jest.fn((key: string, fallback: unknown) => {
      const values: Record<string, unknown> = { AUTH_USER: 'admin', AUTH_PASSWORD: 'admin123' };
      return values[key] ?? fallback;
    }),
  } as unknown as ConfigService;
  const jwt = { signAsync: jest.fn().mockResolvedValue('signed-token') } as unknown as JwtService;
  const service = new AuthService(jwt, config);

  it('signs a JWT for valid credentials', async () => {
    const result = await service.login({ username: 'admin', password: 'admin123' });
    expect(result).toEqual({ accessToken: 'signed-token', tokenType: 'Bearer' });
  });

  it('rejects invalid credentials', async () => {
    await expect(service.login({ username: 'admin', password: 'wrong' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
