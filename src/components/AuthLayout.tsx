/** The log in and sign up pages: the form, with a picture beside it on wide screens. */
export default function AuthLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto grid max-w-7xl items-stretch gap-16 px-4 pt-12 lg:grid-cols-2 lg:pt-16">
      <div className="mx-auto card w-full max-w-lg p-6 sm:p-10">
        <h1 className="page-title mb-8">{title}</h1>
        {children}
      </div>
      <div className="relative hidden min-h-[36rem] overflow-hidden rounded-[2rem] lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/living-room.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[62%_50%]" />
      </div>
    </main>
  );
}
