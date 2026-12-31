import SceneArt from "./SceneArt";

/** The log in and sign up pages: the form, with a picture beside it on wide screens. */
export default function AuthLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="mx-auto grid max-w-6xl items-stretch gap-16 px-4 pt-12 lg:grid-cols-2 lg:pt-16">
      <div className="mx-auto w-full max-w-md lg:py-10">
        <h1 className="page-title mb-8">{title}</h1>
        {children}
      </div>
      <div className="relative hidden min-h-[36rem] overflow-hidden rounded-lg lg:block">
        <div className="absolute inset-0"><SceneArt seed="b" type="bnb" /></div>
      </div>
    </main>
  );
}
