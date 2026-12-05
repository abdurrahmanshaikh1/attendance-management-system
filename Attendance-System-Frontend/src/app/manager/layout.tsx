import Workspace from "@/components/experience/Workspace";
export const dynamic = "force-dynamic";
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import React from 'react';


const managerLayout = async ({ children }: { children: React.ReactNode }) => {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  } else {
    if (!user.isVerified) {
      redirect('/un-verified');
    }
  }
  if (!user.roles.includes('manager')) {
    redirect('/unauthorized');
  }
  return (<Workspace user={{ firstName: user.firstName, role: 'manager', canOpenAdmin: user.roles.includes('admin') }}>{children}</Workspace>);
};

export default managerLayout;
