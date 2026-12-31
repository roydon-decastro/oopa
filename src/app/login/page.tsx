import AuthForm from "@/components/AuthForm";
import AuthLayout from "@/components/AuthLayout";
import { safeNext } from "@/lib/status";

export const metadata = { title: "Log in · Athom" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <AuthLayout title="Log in">
      <AuthForm mode="login" next={safeNext(next)} />
    </AuthLayout>
  );
}
