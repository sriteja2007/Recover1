import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Sparkles } from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import {
  AlertBanner,
  Button,
  Card,
  Input,
  PageHeader,
} from '@/components/ui/primitives';

export function AuthPage() {
  const { mode, isSupabaseReady, repository, refreshUser, switchAppMode } = useAuthMode();
  const navigate = useNavigate();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (isSignUp && repository.signUp) {
        await repository.signUp({ email, password, fullName, department });
      } else if (repository.signIn) {
        await repository.signIn({ email, password });
      }
      await refreshUser();
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <PageHeader
        eyebrow="Campus Account"
        title={isSignUp ? 'Register Campus Account' : 'Sign In to Connected Mode'}
        description="Use your college email address for live Supabase authentication and RLS-protected workflows."
      />

      {mode === 'demo' ? (
        <AlertBanner
          tone="info"
          title="Demo Mode is active"
          message={
            isSupabaseReady
              ? 'You are currently exploring Demo Mode. Switch to Connected Mode to sign in with Supabase Auth.'
              : 'Supabase environment variables are not configured yet. Explore everything in Demo Mode without an account!'
          }
          action={
            isSupabaseReady ? (
              <Button size="sm" onClick={() => void switchAppMode('connected')}>
                Switch to Connected
              </Button>
            ) : (
              <Button size="sm" onClick={() => navigate('/dashboard')}>
                <Sparkles className="h-3.5 w-3.5" />
                Go to Demo
              </Button>
            )
          }
        />
      ) : null}

      {mode === 'connected' ? (
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error ? <AlertBanner tone="error" title="Authentication error" message={error} /> : null}

            {isSignUp ? (
              <>
                <div>
                  <label htmlFor="auth-fullname" className="mb-1 block text-xs font-semibold">
                    Full Name
                  </label>
                  <Input
                    id="auth-fullname"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g., Aarav Kulkarni"
                  />
                </div>
                <div>
                  <label htmlFor="auth-dept" className="mb-1 block text-xs font-semibold">
                    Department &amp; Year
                  </label>
                  <Input
                    id="auth-dept"
                    required
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    placeholder="e.g., B.Tech CSE (3rd Year)"
                  />
                </div>
              </>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold">
                Campus Email
              </label>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@nalandatech.edu.in"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold">
                Password
              </label>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <Button type="submit" className="w-full" disabled={busy}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Authenticating...' : isSignUp ? 'Create Student Account' : 'Sign In'}
            </Button>

            <button
              type="button"
              onClick={() => setIsSignUp((v) => !v)}
              className="w-full text-center text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400 cursor-pointer"
            >
              {isSignUp ? 'Already have an account? Sign in' : 'New student? Create an account'}
            </button>
          </form>
        </Card>
      ) : null}
    </div>
  );
}
