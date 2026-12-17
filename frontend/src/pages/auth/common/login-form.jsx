import React, { useState } from 'react';
import Textinput from '@/components/ui/Textinput';
import * as yup from 'yup';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import Checkbox from '@/components/ui/Checkbox';
import { useNavigate } from 'react-router-dom';
import Button from '@/components/ui/Button';
import { Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useLoginMutation } from '@/store/api/auth/authApiSlice';
import { setUser } from '@/store/api/auth/authSlice';
import { toast } from 'react-toastify';
import AuthService from '@/services/AuthService';
import { describeError } from '@/lib/errorEnvelope';
import { prefetchFoundationPack } from '@/prefetch/scmBootstrap';

const LoginForm = () => {
  // const [login, { isLoading, isError, error, isSuccess }] = useLoginMutation();
  const [isLoading, setIsLoading] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);

  const dispatch = useDispatch();

  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    
    setIsLoading(true);
    try {
      const data = {
        email,
        password,
      };
      
      const svc = new AuthService();

      // Step 1 — authenticate. Only credential/network failures belong to this step.
      let token;
      try {
        ({ token } = await svc.login(data));
      } catch (error) {
        toast.error(describeError(error, { action: "sign in", fallback: "Sign-in failed. Please try again." }).message);
        setIsLoading(false);
        return;
      }

      if (!token) {
        toast.error("Sign-in did not return a session. Please try again.");
        setIsLoading(false);
        return;
      }

      // Save token and login time in localStorage
      const loginTime = new Date().getTime();
      localStorage.setItem('token', token);
      localStorage.setItem('loginTime', loginTime);

      // Update Authorization header for future requests
      svc.axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;

      // Step 2 — load the profile. A failure here is NOT a failed login; the
      // token is valid, so say exactly that instead of "login failed" and
      // leaving the user half-signed-in.
      let loggedInUserInfo;
      try {
        loggedInUserInfo = await svc.getCurrentUser();
      } catch (error) {
        const described = describeError(error, { action: "load your profile" });
        if (described.kind === "auth" || !token) {
          localStorage.removeItem('token');
          localStorage.removeItem('loginTime');
          delete svc.axios.defaults.headers.common['Authorization'];
          toast.error("Your session could not be verified. Please sign in again.");
          setIsLoading(false);
          return;
        }
        toast.warn(`Signed in, but your profile could not be loaded: ${described.message}. Try reloading the page.`);
        loggedInUserInfo = null;
      }

      if (loggedInUserInfo) {
        localStorage.setItem('user', JSON.stringify(loggedInUserInfo));
      }

      toast.success('Login Successful');

      // Update Redux state
      if (loggedInUserInfo) {
        dispatch(setUser(loggedInUserInfo));
      }

      await prefetchFoundationPack();

      navigate('/dashboard-hub', { replace: true });
    } catch (error) {
      toast.error(describeError(error, { action: "sign in" }).message);
    }
    
    setIsLoading(false);
  }  
  
  const [checked, setChecked] = useState(false);

  return (
    <form onSubmit={handleSubmit} className='space-y-4' autoComplete='on'>
      <Textinput
        label='email or username'

        defaultValue='dashcode@gmail.com'
        type='text'
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className='h-[48px] font-bold'

      />
      <Textinput
        label='password'
        type={showPassword ? 'text' : 'password'}
        defaultValue='dashcode'
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className='h-[48px]'
      />

      <Checkbox
        value={showPassword}
        label='Show password'
        onChange={() => setShowPassword(!showPassword)}
      />
      <div className='flex justify-end'>
        {/* <Link
          to='/forgot-password'
          className='text-sm text-slate-800 dark:text-slate-400 leading-6 font-medium'
        >
          Forgot Password?
        </Link> */}
      </div>

      <Button
        type='submit'
        text='Sign in'
        className='
          w-full h-[48px] rounded-lg font-semibold text-lg transition-all duration-300 shadow-md hover:shadow-lg
          bg-gradient-to-r from-green-500 to-blue-500 text-white
          hover:from-blue-600 hover:to-purple-600
        '
        isLoading={isLoading}
      />
    </form>
  );
};

export default LoginForm;
