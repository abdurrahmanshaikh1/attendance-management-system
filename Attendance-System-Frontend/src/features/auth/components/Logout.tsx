"use client";

import { useRouter } from "next/navigation";
import { useDispatch } from "react-redux";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { logout } from "@/redux/slices/authSlice";
import { useLogoutApi } from "../hooks/useAuthApi";
import { useState } from "react";

export default function Logout() {
  const router = useRouter();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const { mutate, isPending } = useLogoutApi();

  return (
    <div>
      <button type="button" disabled={isPending} onClick={() => {
        setFailed(false);
        mutate(undefined, {
          onSuccess: () => {
            queryClient.clear();
            dispatch(logout());
            router.replace("/login");
            router.refresh();
          },
          onError: () => setFailed(true),
        });
      }} className="flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm text-[#ff716c] hover:bg-white/5">
        <LogOut size={18} />{isPending ? "Signing out…" : "Sign out"}
      </button>
      {failed && <p role="alert" className="px-3.5 text-xs text-[#ff716c]">Could not sign out. Try again.</p>}
    </div>
  );
}
