import { isProductionLike } from './runtime-environment';

describe('isProductionLike', () => {
  const original = process.env.NODE_ENV;
  afterEach(() => {
    if (original === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = original;
  });

  it.each(['production', 'Production', ' production ', 'staging', 'preview', 'uat', 'prod'])(
    'treats %j as production-like',
    (value) => {
      process.env.NODE_ENV = value;
      expect(isProductionLike()).toBe(true);
    },
  );

  it.each(['development', 'Development', 'test'])('treats %j as local development', (value) => {
    process.env.NODE_ENV = value;
    expect(isProductionLike()).toBe(false);
  });

  it('treats an unset NODE_ENV as local development', () => {
    delete process.env.NODE_ENV;
    expect(isProductionLike()).toBe(false);
  });
});
