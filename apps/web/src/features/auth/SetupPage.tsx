import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { ApiError } from '../../lib/api';
import { Banner, Button, Input } from '../../ui';
import { AuthCard } from './AuthCard';
import { useSetup } from './auth';

export function SetupPage() {
  const setup = useSetup();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const err = setup.error instanceof ApiError ? setup.error : null;
  const short = password.length > 0 && password.length < 12;
  return (
    <AuthCard title="Create your account" subtitle="You’re the only user. Keep this password safe.">
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          setup.mutate(
            { email, password },
            {
              onSuccess: () =>
                void navigate({ to: '/settings/connections', search: { onboarding: 1 } }),
            },
          );
        }}
      >
        {err && !err.fields && <Banner tone="danger">{err.message}</Banner>}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={err?.fields?.email}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={12}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          helper="At least 12 characters"
          error={
            err?.fields?.password ?? (short ? `${12 - password.length} more characters` : undefined)
          }
        />
        <Button type="submit" block loading={setup.isPending} disabled={password.length < 12}>
          Create account
        </Button>
      </form>
    </AuthCard>
  );
}
