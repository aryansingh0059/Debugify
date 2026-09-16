import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from 'axios';

/**
 * AuthPage — Technical Minimalist Login/Register
 * Matches new Debugify design system: paper, forest, JetBrains Mono
 */
const AuthPage = ({ onAuthSuccess, onBackToLanding }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorStatus, setErrorStatus] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSuccessMessage('');
    setErrorStatus('');

    try {
      const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000';
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/register';
      const payload = isLogin ? { email, password } : { name, email, password };
      const response = await axios.post(`${apiUrl}${endpoint}`, payload);

      if (!isLogin) {
        setSuccessMessage('Registration successful. Please sign in to continue.');
        setName(''); setEmail(''); setPassword('');
        setTimeout(() => { setSuccessMessage(''); setIsLogin(true); }, 2500);
      } else if (response.data.token) {
        const token = response.data.token;
        const user = response.data.user || response.data;
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        localStorage.setItem('debugify_token', token);
        onAuthSuccess(token, user);
      }
    } catch (err) {
      console.error('[Auth Error]:', err);
      setErrorStatus(err.response?.data?.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md relative z-10">

        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-10 h-10 bg-forest flex items-center justify-center mb-5">
            <span className="font-mono text-paper font-bold text-sm">&lt;/&gt;</span>
          </div>
          <h1 className="font-grotesk font-bold text-grid text-2xl tracking-tight" style={{ letterSpacing: '-0.03em' }}>
            DEBUGIFY
          </h1>
          <p className="font-mono text-2xs tracking-widest text-grid/35 mt-1.5">
            AI-POWERED CODE REVIEW
          </p>
        </div>

        {/* Auth Card */}
        <div className="relative border border-grid/20 bg-paper">
          {/* Corner markers */}
          {['tl','tr','bl','br'].map(pos => (
            <div key={pos} className={`corner-marker ${pos}`} />
          ))}

          {/* Tab switcher */}
          <div className="flex border-b border-grid/15">
            {['SIGN IN', 'REGISTER'].map((tab, i) => {
              const active = (i === 0) === isLogin;
              return (
                <button
                  key={tab}
                  onClick={() => { setIsLogin(i === 0); setErrorStatus(''); setSuccessMessage(''); }}
                  className={`flex-1 py-3.5 font-mono text-2xs tracking-widest transition-colors duration-150 ${
                    active
                      ? 'bg-forest text-paper'
                      : 'text-grid/40 hover:text-grid/70'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>

          <div className="p-8">
            {/* Status messages */}
            <AnimatePresence mode="wait">
              {(successMessage || errorStatus) && (
                <motion.div
                  key={successMessage ? 'success' : 'error'}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.15 }}
                  className={`mb-6 px-4 py-3 border flex items-start gap-2.5 ${
                    successMessage
                      ? 'border-forest/20 bg-forest/5'
                      : 'border-coral/25 bg-coral/5'
                  }`}
                >
                  <div className={`w-1.5 h-1.5 flex-shrink-0 mt-0.5 ${successMessage ? 'bg-mint' : 'bg-coral'}`} />
                  <p className={`font-mono text-xs tracking-wide ${successMessage ? 'text-forest' : 'text-coral'}`}>
                    {successMessage || errorStatus}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-5">
              <AnimatePresence mode="wait">
                <motion.div
                  key={isLogin ? 'login' : 'register'}
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ duration: 0.15 }}
                  className="space-y-5"
                >
                  {!isLogin && (
                    <div>
                      <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5">FULL NAME</label>
                      <input
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        placeholder="John Doe"
                        required
                        className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/50 transition-colors duration-150"
                        style={{ borderRadius: 0 }}
                      />
                    </div>
                  )}

                  <div>
                    <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5">EMAIL ADDRESS</label>
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/50 transition-colors duration-150"
                      style={{ borderRadius: 0 }}
                    />
                  </div>

                  <div>
                    <label className="font-mono text-2xs tracking-widest text-grid/40 block mb-1.5">PASSWORD</label>
                    <input
                      type="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="w-full border border-grid/20 bg-white px-4 py-2.5 font-sans text-sm text-grid/70 placeholder-grid/25 outline-none focus:border-forest/50 transition-colors duration-150"
                      style={{ borderRadius: 0 }}
                    />
                  </div>
                </motion.div>
              </AnimatePresence>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-forest text-paper font-mono text-xs tracking-widest hover:bg-forest-light disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150 flex items-center justify-center gap-2"
              >
                {loading ? (
                  <>
                    <motion.span
                      animate={{ rotate: 360 }}
                      transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                      className="inline-block w-3.5 h-3.5 border border-paper/40 border-t-paper"
                      style={{ borderRadius: '50%' }}
                    />
                    PROCESSING...
                  </>
                ) : (
                  <>{isLogin ? 'SIGN IN' : 'CREATE ACCOUNT'} →</>
                )}
              </button>
            </form>

            {/* Footer links */}
            <div className="mt-6 pt-5 border-t border-grid/10 text-center">
              <p className="font-mono text-[10px] text-grid/30 tracking-widest leading-5">
                BY CONTINUING, YOU AGREE TO OUR{' '}
                <button className="underline hover:text-grid/55 transition-colors duration-150">TERMS</button>{' '}
                AND{' '}
                <button className="underline hover:text-grid/55 transition-colors duration-150">PRIVACY POLICY</button>
              </p>
            </div>
          </div>
        </div>

        {/* Back link */}
        <div className="mt-6 text-center">
          <button
            onClick={onBackToLanding}
            className="font-mono text-2xs tracking-widest text-grid/30 hover:text-forest transition-colors duration-150"
          >
            ← BACK TO DEBUGIFY
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuthPage;
