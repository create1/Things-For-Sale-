import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ApiError } from '../../lib/api';
import { Banner, Button, Input } from '../../ui';
import { AuthCard } from './AuthCard';
import { useLogin } from './auth';

export function LoginPage({ redirect }: { redirect?: string }) {
  const login = useLogin();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  const err = login.error instanceof ApiError ? login.error : null;
  return (
    <AuthCard
      title={needTotp ? 'Enter your code' : 'Sign in'}
      subtitle={needTotp ? 'Open your authenticator app for the 6-digit code.' : undefined}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate(
            { email, password, totp: needTotp ? totp : undefined },
            {
              onSuccess: (r) => {
                if (r.totpRequired) setNeedTotp(true);
                else void navigate({ to: redirect && redirect.startsWith('/') ? redirect : '/' });
              },
            },
          );
        }}
      >
        {err && <Banner tone="danger">{err.message}</Banner>}
        {!needTotp ? (
          <>
            <Input
              label="Email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </>
        ) : (
          <Input
            label="Authentication code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={totp}
            onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
          />
        )}
        <Button type="submit" block loading={login.isPending}>
          {needTotp ? 'Verify' : 'Sign in'}
        </Button>
      </form>
    </AuthCard>
  );
}
