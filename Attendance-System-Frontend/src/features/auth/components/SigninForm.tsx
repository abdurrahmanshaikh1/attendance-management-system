"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useHydrated } from '../hooks/useHydrated';
import { useForm } from 'react-hook-form';
import { useLogin } from '../hooks/useAuthApi';
import { setUser } from '@/redux/slices/authSlice';
import { useDispatch } from 'react-redux';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Loader2, Sparkles } from 'lucide-react';
import LabelInput from './LabelInput';

const googleSignInMessages = new Map([
  ["interrupted", "Google sign-in did not finish. Try again in this tab."],
  ["state-cookie-missing", "The Google sign-in session cookie was missing. Start again here in a browser that allows cookies for this site."],
  ["state-mismatch", "This Google sign-in attempt no longer matches your session. Start again and complete sign-in in one tab."],
  ["failed", "Google sign-in requires a verified attendance account with the same email. You can also use your attendance password."],
  ["processing-error", "We could not complete Google sign-in. Try again or use your attendance password."],
  ["unavailable", "Google sign-in is unavailable."],
]);

const SigninForm = () => {
  const [errormsg, seterrormsg] = useState("");
  const ready = useHydrated();
  const dispatch = useDispatch();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect");
  const google = searchParams.get("google");
  const googleMessage = googleSignInMessages.get(google ?? "");
  const passwordChanged = searchParams.get("passwordChanged") === "1";

  const { register, handleSubmit, formState: { errors } } = useForm<{
    email: string;
    password: string;
  }>();

  const { mutate: loginUser, isPending: isLoggingIn } = useLogin();

  const onSubmit = (formData: { email: string; password: string }) => {
    seterrormsg("");
    loginUser(formData, {
      onSuccess: (user) => {
        const role = user.role?.name || "user";
        dispatch(setUser({ ...user, id: user._id, role }));
        const home = !user.isVerified ? "/un-verified" :
          role === "student" ? "/" : role === "user" ? "/unauthorized" : `/${role}`;
        const allowedRedirect = role === "student" ? ["/","/attendance","/leaves"].includes(redirect||"") :
          redirect === home || redirect?.startsWith(`${home}/`);
        router.replace(user.isVerified && allowedRedirect && redirect && !redirect.includes("\\") ? redirect : home);
        router.refresh();
      },
      onError: (err) => {
        seterrormsg(err.message || "Unable to sign in. Try again.");
      },
    });
  };

  return (
    // Background ko thoda off-white (gray-50) rakha hai taaki white card chamke
    <div className="auth-form-wrap">

      <div className="w-full max-w-[480px] z-10">
        {/* Is div mein main border aur shadow hai */}
        <div className="auth-card">

          {/* Header */}
          <div className="text-center mb-10">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-100 mb-6">
              <Sparkles size={26} />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 tracking-tight">Welcome back.</h1>
            <p className="text-gray-500 mt-2 font-medium">Your campus is ready when you are.</p>
          </div>

          {/* Error Message */}
          {passwordChanged && !errormsg && <p role="status" className="mb-5 text-sm">Password changed. Sign in with your new password.</p>}
          {(errormsg || googleMessage) && (
            <div role="alert" className="flex items-center gap-3 bg-red-50 text-red-600 px-4 py-3 rounded-2xl border border-red-200 mb-8 animate-in fade-in slide-in-from-top-2 duration-300">
              <AlertCircle size={18} />
              <p className="text-sm font-semibold">{errormsg || googleMessage}</p>
            </div>
          )}

          <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            <LabelInput
              label="Email Address"
              type="email"
              autoComplete="username"
              placeholder="name@example.com"
              error={errors.email ? "Email is required" : ""}
              {...register("email", { required: true })}
            />

            <div className="space-y-1">
              <LabelInput
                label="Password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                error={errors.password ? "Password is required" : ""}
                {...register("password", { required: true })}
              />
              <div className="flex flex-wrap justify-between gap-2 pt-1">
                <Link href="/forgot-password" className="text-xs font-bold text-blue-600 hover:underline">
                  Forgot password?
                </Link>
                <a href="/un-verified" className="text-xs font-bold text-blue-600 hover:text-blue-700 hover:underline transition-all">
                  Resend verification email
                </a>
              </div>
            </div>

            <button
              type="submit"
              disabled={!ready || isLoggingIn}
              className="group w-full h-[58px] bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl transition-all duration-300 flex items-center justify-center gap-3 shadow-lg shadow-blue-100 disabled:bg-blue-400 disabled:shadow-none mt-4"
            >
              {isLoggingIn ? (
                <Loader2 className="animate-spin" size={24} />
              ) : (
                <>
                  <span>Sign In</span>

                </>
              )}
            </button>
          </form>

          <a href="/auth/google" className="mt-4 flex min-h-12 items-center justify-center rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Continue with Google
          </a>
          <div className="mt-10 pt-6 border-t border-gray-100 text-center">
            <p className="text-gray-500 font-medium">
              New here?{" "}
              <a href="/register" className="text-blue-600 font-bold hover:text-blue-700 transition-colors">
                Create an account
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
export default SigninForm;
