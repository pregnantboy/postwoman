import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('loadConfig', () => {
  it('applies defaults', () => {
    expect(loadConfig({})).toEqual({ NODE_ENV: 'development', LOG_LEVEL: 'info', PORT: 3000 });
  });

  it('names the bad key without printing its value', () => {
    expect(() => loadConfig({ PORT: 'secret-ish-value' })).toThrow(/^Invalid config: PORT$/);
  });
});
