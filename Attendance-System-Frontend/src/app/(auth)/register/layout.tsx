import React from "react";
import type { Viewport } from "next";
import AuthLayout from "../AuthLayout";

const layout = ({ children }: { children: React.ReactNode }) => {
  return <AuthLayout imageUrl="/images/signin.webp">{children}</AuthLayout>;
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default layout;
