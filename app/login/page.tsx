import MathField from "../math-field";
import { Suspense } from "react";
import SignIn from "./sign-in";

export default function LoginPage() {
  return <main className="ice-sculpt-bg desk-gate flex min-h-screen items-center justify-center px-4"><MathField/>
    <section className="w-full max-w-sm border border-black bg-[#fdfdfa] p-8">
      <p className="folio">YSL AI / PRIVATE WORKSPACE</p>
      <h1 className="my-4 cyber-glitch" data-text="The Thinking Desk">The Thinking Desk</h1>
      <p className="mb-6 text-sm">Sign in with your authorized Google account to enter the studio.</p>
      <Suspense fallback={null}><SignIn/></Suspense>
    </section>
  </main>;
}
