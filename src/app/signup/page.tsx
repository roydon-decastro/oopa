import AuthForm from "@/components/AuthForm";
import AuthLayout from "@/components/AuthLayout";
import { safeNext } from "@/lib/status";

export const metadata = { title: "Create an account · Athom" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ role?: string; next?: string }> }) {
  const { role, next } = await searchParams;
  return (
    <AuthLayout title="Create your account">
      <AuthForm mode="signup" defaultRole={role === "owner" ? "owner" : "renter"} next={safeNext(next)} />
    </AuthLayout>
  );
}
