import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async login(dto: LoginDto): Promise<{ accessToken: string; tokenType: string }> {
    const user = this.config.get('AUTH_USER', 'admin');
    const password = this.config.get('AUTH_PASSWORD', 'admin123');
    if (dto.username !== user || dto.password !== password) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const accessToken = await this.jwt.signAsync({
      sub: dto.username,
      username: dto.username,
      roles: ['ADMIN'],
    });
    return { accessToken, tokenType: 'Bearer' };
  }
}
