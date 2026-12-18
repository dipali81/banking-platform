export function validateEnv(config: Record<string, unknown>) {
  const isProd = (config.NODE_ENV || 'development') === 'production';
  const errors: string[] = [];
  const require = (name: string) => {
    if (config[name] === undefined || config[name] === null || String(config[name]).trim() === '') {
      errors.push(`${name} is required`);
    }
  };

  if (isProd) {
    require('DB_HOST');
    require('DB_NAME');
    require('DB_USER');
    require('DB_PASSWORD');
    require('REDIS_HOST');
    if (String(config.DB_PASSWORD || '').toLowerCase() === 'your_password') {
      errors.push('DB_PASSWORD must be set to the real database password in production');
    }
    if (config.DB_SYNCHRONIZE === 'true') {
      errors.push('DB_SYNCHRONIZE must be false in production (use migrations/schema.sql)');
    }
    if (config.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true') {
      errors.push('DB_ALLOW_PUBLIC_KEY_RETRIEVAL must be false in production; use TLS instead');
    }
  }

  if (errors.length) {
    throw new Error(`Invalid environment configuration:\n - ${errors.join('\n - ')}`);
  }
  return config;
}
