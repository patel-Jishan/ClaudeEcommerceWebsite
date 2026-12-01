import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../services/api';
import { useShop } from '../context/Shop';
import { useTitle } from '../hooks';
import { Form } from '../components/ui';

const Shell = ({ title, intro, children }) => (
  <div className="wrap grid min-h-[70vh] items-stretch gap-10 py-10 lg:grid-cols-2">
    <div className="hidden flex-col justify-end bg-ink p-12 text-white lg:flex"><p className="display text-6xl">Your orders, wishlist and addresses in one place.</p></div>
    <div className="mx-auto w-full max-w-md self-center"><h1 className="display text-5xl">{title}</h1>{intro && <p className="mt-3 mb-6 text-stone">{intro}</p>}<div className="mt-6">{children}</div></div>
  </div>
);
const email = { name: 'email', label: 'Email address', type: 'email', full: true, auto: 'email' };
const pass = (label = 'Password', auto = 'current-password') => ({ name: 'password', label, type: 'password', full: true, auto });

function useRedirect() {
  const { state } = useLocation();
  const from = state?.from;
  return from?.startsWith('/') && !['/login', '/register'].includes(from) ? from : '/account';
}
export function Login() {
  useTitle('Sign in');
  const { signIn, user } = useShop(), to = useRedirect();
  if (user) return <Navigate to={to} replace />;
  return <Shell title="Sign in"><Form fields={[email, pass()]} submitLabel="Sign in" onSubmit={async (body) => signIn((await api('/auth/login', { method: 'POST', body })).user)}><Link className="text-sm underline" to="/forgot-password">Forgot password?</Link></Form><p className="mt-8 text-sm">New here? <Link className="font-semibold text-volt underline" to="/register">Create an account</Link></p></Shell>;
}
export function Register() {
  useTitle('Create account');
  const { signIn, user } = useShop(), to = useRedirect();
  if (user) return <Navigate to={to} replace />;
  return <Shell title="Create account"><Form fields={[{ name: 'name', label: 'Full name', full: true, auto: 'name' }, email, { name: 'phone', label: 'Mobile number (10 digits)', type: 'tel', full: true, auto: 'tel-national' }, pass('Password (8+ characters, with a letter and a number)', 'new-password'), { name: 'whatsappOptIn', type: 'checkbox', label: 'Send me order updates on WhatsApp' }, { name: 'marketingOptIn', type: 'checkbox', label: 'Email me offers and new arrivals' }]} submitLabel="Create account" onSubmit={async (body) => signIn((await api('/auth/register', { method: 'POST', body })).user)} /><p className="mt-8 text-sm">Already registered? <Link className="font-semibold text-volt underline" to="/login">Sign in</Link></p></Shell>;
}
export function Forgot() {
  useTitle('Forgot password');
  const [message, setMessage] = useState('');
  return <Shell title="Reset your password" intro="Enter the email on your account.">{message ? <p role="status">{message}</p> : <Form fields={[email]} submitLabel="Send reset link" onSubmit={async (body) => setMessage((await api('/auth/forgot-password', { method: 'POST', body })).message)} />}<Link className="mt-6 inline-block text-sm underline" to="/login">Back to sign in</Link></Shell>;
}
export function Reset() {
  useTitle('New password');
  const [params] = useSearchParams(), navigate = useNavigate();
  return <Shell title="Choose a new password"><Form fields={[pass('New password', 'new-password')]} submitLabel="Update password" onSubmit={async (b) => { await api('/auth/reset-password', { method: 'POST', body: { ...b, token: params.get('token') || '' } }); navigate('/login'); }} /></Shell>;
}
