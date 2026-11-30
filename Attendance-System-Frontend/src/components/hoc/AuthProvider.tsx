'use client';

import { setUser } from '@/redux/slices/authSlice';
import { useEffect } from 'react';
import { useDispatch } from 'react-redux';

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const dispatch = useDispatch();

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(res => res.json())
      .then(data => {
        dispatch(setUser(data.user || null));
      })
      .catch(() => {
        dispatch(setUser(null));
      });
  }, [dispatch]);

  return <>{children}</>;
}
