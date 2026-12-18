export function validateEnv(config: Record<string, unknown>) {
  const isProd = (config.NODE_ENV || 'development') === 'production';
  const errors: string[] = [];
  const require = (name: string) => {
    if (!config[name] || String(config[name]).trim() === '') errors.push(`${name} is required`);
  };

  const secret = String(config.JWT_SECRET || '');
  const placeholders = ['change-this', 'replace-with', 'your-secret', 'admin123'];
  require('JWT_SECRET');

  if (isProd) {
    if (secret.length < 32) errors.push('JWT_SECRET must be at least 32 characters in production');
    if (placeholders.some((value) => secret.toLowerCase().includes(value))) {
      errors.push('JWT_SECRET must not be a placeholder in production');
    }
    require('AUTH_USER');
    require('AUTH_PASSWORD');
    if (String(config.AUTH_USER) === 'admin' && String(config.AUTH_PASSWORD) === 'admin123') {
      errors.push('Default credentials must be changed in production');
    }
    if (String(config.AUTH_PASSWORD || '').length < 12) {
      errors.push('AUTH_PASSWORD must be at least 12 characters in production');
    }
  }

  if (errors.length) {
    throw new Error(`Invalid environment configuration:\n - ${errors.join('\n - ')}`);
  }
  return config;
}
