import AuthStage from "@/components/experience/AuthStage";
export default function AuthLayout({ children }: { children: React.ReactNode; imageUrl?: string }) { return <AuthStage>{children}</AuthStage>; }
