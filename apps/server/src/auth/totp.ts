import { authenticator } from 'otplib';

authenticator.options = { step: 30, window: 1 };

export const totp = {
  generateSecret: () => authenticator.generateSecret(20),
  otpauthUrl: (email: string, secret: string) => authenticator.keyuri(email, 'ListOnce', secret),
  verify: (secret: string, code: string) =>
    /^\d{6}$/.test(code) && authenticator.verify({ token: code, secret }),
  /** For tests. */
  generate: (secret: string) => authenticator.generate(secret),
};
