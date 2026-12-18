import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('reports UP when MySQL and Redis respond', async () => {
    const dataSource = { query: jest.fn().mockResolvedValue([{ ok: 1 }]) };
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const controller = new HealthController(dataSource as any, redis as any);

    const result = await controller.check();

    expect(result).toMatchObject({ status: 'UP', service: 'core-service', db: true, redis: true });
  });

  it('reports DEGRADED when a dependency fails', async () => {
    const dataSource = { query: jest.fn().mockRejectedValue(new Error('mysql down')) };
    const redis = { ping: jest.fn().mockResolvedValue('PONG') };
    const controller = new HealthController(dataSource as any, redis as any);

    const result = await controller.check();

    expect(result).toMatchObject({ status: 'DEGRADED', db: false, redis: true });
  });
});
