import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Sparkles,
  UserPlus,
  X,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { User } from '../types';
import { loginAccount, signUpAccount } from '../utils/movixaAuth';
import { useBackHandler } from '../utils/backNavigation';
import confetti from 'canvas-confetti';

interface LoginScreenProps {
  onLogin: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Create New Account Modal State
  const [showSignUpModal, setShowSignUpModal] = useState(false);
  const [signUpFullName, setSignUpFullName] = useState('');
  const [signUpUsername, setSignUpUsername] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('');
  const [showSignUpPassword, setShowSignUpPassword] = useState(false);
  const [signUpError, setSignUpError] = useState<string | null>(null);

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.6 },
        colors: ['#ec4899', '#a855f7', '#eab308'],
      });
    } catch {
      // ignore
    }
  };

  const resetSignUpFields = () => {
    setSignUpFullName('');
    setSignUpUsername('');
    setSignUpPassword('');
    setSignUpConfirmPassword('');
    setShowSignUpPassword(false);
    setSignUpError(null);
  };

  useBackHandler(showSignUpModal, () => {
    resetSignUpFields();
    setShowSignUpModal(false);
  }, 30);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setStatusMessage(null);

    if (!username.trim() || !password) {
      setLoginError('Both username and password are required.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await loginAccount(username, password);
      if (!result.ok || !result.user) {
        setLoginError(result.error || 'Invalid username or password. Please try again.');
        return;
      }

      setUsername('');
      setPassword('');
      triggerConfetti();
      onLogin(result.user);
    } catch {
      setLoginError('Unable to verify credentials right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignUpError(null);

    if (!signUpFullName.trim() || !signUpUsername.trim() || !signUpPassword) {
      setSignUpError('Please enter your full name, username, and password.');
      return;
    }

    if (signUpPassword !== signUpConfirmPassword) {
      setSignUpError('Passwords do not match.');
      return;
    }

    setIsLoading(true);
    try {
      const result = await signUpAccount({
        username: signUpUsername,
        displayName: signUpFullName,
        password: signUpPassword,
      });

      if (!result.ok || !result.user) {
        setSignUpError(result.error || 'Could not create your account. Please try again.');
        return;
      }

      resetSignUpFields();
      setShowSignUpModal(false);
      setStatusMessage('Account created! Signing you in...');
      triggerConfetti();
      onLogin(result.user);
    } catch {
      setSignUpError('Unable to create your account right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full h-full min-h-screen bg-black flex flex-col justify-between py-6 px-5 select-none overflow-y-auto no-scrollbar relative">
      {/* Top Language Indicator */}
      <div className="w-full flex justify-center pt-1">
        <span className="text-xs text-zinc-500">English (US)</span>
      </div>

      {/* Center Login Form */}
      <div className="w-full max-w-sm mx-auto my-auto py-4 space-y-6 animate-in fade-in duration-500">
        {/* Logo: Movixa Only */}
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600 flex items-center justify-center text-white shadow-xl shadow-pink-500/30 mb-1">
            <Sparkles size={32} />
          </div>
          <h1 className="font-instagram text-6xl font-bold tracking-wide bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(236,72,153,0.4)]">
            Movixa
          </h1>
          <p className="text-xs text-zinc-400 font-medium">
            Sign in with your Movixa account
          </p>
        </div>

        {/* Strict Username & Password Login Form */}
        <form onSubmit={handleLoginSubmit} noValidate className="space-y-3">
          <div>
            <label htmlFor="movixa-login-username" className="sr-only">
              Username
            </label>
            <input
              id="movixa-login-username"
              type="text"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setLoginError(null);
              }}
              autoComplete="username"
              placeholder="Username"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3.5 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
            />
          </div>

          <div className="relative">
            <label htmlFor="movixa-login-password" className="sr-only">
              Password
            </label>
            <input
              id="movixa-login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setLoginError(null);
              }}
              autoComplete="current-password"
              placeholder="Password"
              className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-3.5 pr-10 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500 transition-colors"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-1"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {loginError && (
            <div
              role="alert"
              className="flex items-start gap-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2"
            >
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{loginError}</span>
            </div>
          )}

          {statusMessage && (
            <div className="flex items-start gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
              <span>{statusMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full py-3 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-sm rounded-xl shadow-lg shadow-pink-500/20 transition-all flex items-center justify-center gap-2 active:scale-98 disabled:opacity-50"
          >
            {isLoading ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <span>Log in</span>
            )}
          </button>
        </form>
      </div>

      {/* Footer: Create New Account Button & Movixa Brand */}
      <div className="w-full max-w-sm mx-auto text-center border-t border-zinc-900 pt-4 space-y-3">
        <button
          type="button"
          onClick={() => {
            resetSignUpFields();
            setShowSignUpModal(true);
          }}
          className="w-full py-2.5 border border-pink-500/50 hover:border-pink-500 text-pink-400 hover:text-white hover:bg-pink-500/10 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-2 active:scale-98"
        >
          <UserPlus size={15} />
          <span>Create new account</span>
        </button>

        <div className="flex items-center justify-center gap-1.5 pt-1">
          <span className="font-instagram text-lg bg-gradient-to-r from-pink-400 via-rose-300 to-amber-200 bg-clip-text text-transparent">
            Movixa
          </span>
          <span className="text-[10px] text-zinc-600 tracking-wider">• 2026</span>
        </div>
      </div>

      {/* Create New Account Modal */}
      {showSignUpModal && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-3xl p-5 space-y-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex items-center justify-between border-b border-zinc-900 pb-2">
              <div className="flex items-center gap-2">
                <UserPlus size={18} className="text-pink-500" />
                <h3 className="font-bold text-sm text-white">Create New Movixa Account</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetSignUpFields();
                  setShowSignUpModal(false);
                }}
                className="text-zinc-400 hover:text-white p-1 rounded-full"
                aria-label="Close sign up dialog"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Sign up to see photos, reels, and Today Vibes from your friends.
            </p>

            <form onSubmit={handleSignUpSubmit} noValidate className="space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="signup-fullname"
                  className="text-[11px] text-zinc-400 font-medium"
                >
                  Full Name
                </label>
                <input
                  id="signup-fullname"
                  type="text"
                  value={signUpFullName}
                  onChange={(e) => {
                    setSignUpFullName(e.target.value);
                    setSignUpError(null);
                  }}
                  autoComplete="name"
                  placeholder="Your full name"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-username"
                  className="text-[11px] text-zinc-400 font-medium"
                >
                  Username
                </label>
                <input
                  id="signup-username"
                  type="text"
                  value={signUpUsername}
                  onChange={(e) => {
                    setSignUpUsername(e.target.value);
                    setSignUpError(null);
                  }}
                  autoComplete="username"
                  placeholder="Choose a unique username (a-z, 0-9, ._ -)"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-password"
                  className="text-[11px] text-zinc-400 font-medium"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="signup-password"
                    type={showSignUpPassword ? 'text' : 'password'}
                    value={signUpPassword}
                    onChange={(e) => {
                      setSignUpPassword(e.target.value);
                      setSignUpError(null);
                    }}
                    autoComplete="new-password"
                    placeholder="At least 6 characters"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-3 pr-9 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSignUpPassword(!showSignUpPassword)}
                    aria-label={showSignUpPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 p-0.5"
                  >
                    {showSignUpPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="signup-confirm-password"
                  className="text-[11px] text-zinc-400 font-medium"
                >
                  Confirm Password
                </label>
                <input
                  id="signup-confirm-password"
                  type={showSignUpPassword ? 'text' : 'password'}
                  value={signUpConfirmPassword}
                  onChange={(e) => {
                    setSignUpConfirmPassword(e.target.value);
                    setSignUpError(null);
                  }}
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-pink-500"
                />
              </div>

              {signUpError && (
                <div
                  role="alert"
                  className="flex items-start gap-1.5 text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5"
                >
                  <AlertCircle size={13} className="shrink-0 mt-0.5" />
                  <span>{signUpError}</span>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 bg-gradient-to-r from-pink-500 via-rose-500 to-purple-600 hover:from-pink-600 hover:to-purple-700 text-white font-bold text-xs rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-50"
                >
                  {isLoading ? 'Creating Account...' : 'Sign Up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
