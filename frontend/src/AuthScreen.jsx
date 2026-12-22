import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, LockKeyhole, Mail, MessageSquareText, Sparkles } from "lucide-react";
import { apiRequest } from "./api.js";

export default function AuthScreen({ onAuthenticated, initialError = "" }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [isLoading, setIsLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setIsLoading(true);
    try {
      const result = await apiRequest(`/auth/${mode === "register" ? "register" : "login"}`, {
        method: "POST",
        body: { email, password },
      });
      onAuthenticated(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-paper px-4 py-10">
      <motion.section
        className="w-full max-w-[420px] rounded-[26px] border border-[#e7eae4] bg-white p-7 shadow-soft sm:p-9"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
      >
        <div className="mb-8 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#536b56] text-white">
            <MessageSquareText size={18} />
          </span>
          <span className="font-serif text-[23px] font-semibold tracking-[-0.04em] text-[#30372f]">
            fieldnote<span className="text-[#91a18e]">.</span>
          </span>
        </div>

        <div className="mb-7">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-[#f0f3ed] text-[#6e846d]">
            <Sparkles size={18} />
          </div>
          <h1 className="font-serif text-[31px] tracking-[-0.035em] text-[#30372f]">
            {mode === "register" ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-[#8b9088]">
            {mode === "register"
              ? "Your research and conversations, all in one place."
              : "Sign in to pick up where your research left off."}
          </p>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-[#60675e]">
              Email address
            </span>
            <span className="flex h-11 items-center gap-2.5 rounded-xl border border-[#e5e8e2] px-3 text-[#9aa096] focus-within:border-[#aab9a8]">
              <Mail size={16} />
              <input
                autoComplete="email"
                className="h-full w-full bg-transparent text-[13px] text-[#343a33] outline-none placeholder:text-[#b0b4ac]"
                placeholder="you@example.com"
                required
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </span>
          </label>

          <label className="block">
            <span className="mb-1.5 block text-[12px] font-medium text-[#60675e]">
              Password
            </span>
            <span className="flex h-11 items-center gap-2.5 rounded-xl border border-[#e5e8e2] px-3 text-[#9aa096] focus-within:border-[#aab9a8]">
              <LockKeyhole size={16} />
              <input
                autoComplete={mode === "register" ? "new-password" : "current-password"}
                className="h-full w-full bg-transparent text-[13px] text-[#343a33] outline-none placeholder:text-[#b0b4ac]"
                minLength={8}
                placeholder="At least 8 characters"
                required
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </span>
          </label>

          {error && (
            <p className="rounded-xl border border-[#efded7] bg-[#fff9f6] px-3.5 py-2.5 text-[12px] leading-5 text-[#9a5d4c]">
              {error}
            </p>
          )}

          <button
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#536b56] text-[13px] font-medium text-white transition hover:bg-[#435a46] disabled:cursor-wait disabled:opacity-70"
            disabled={isLoading}
            type="submit"
          >
            {isLoading
              ? "Please wait..."
              : mode === "register"
                ? "Create account"
                : "Sign in"}
            {!isLoading && <ArrowRight size={15} />}
          </button>
        </form>

        <p className="mt-6 text-center text-[12px] text-[#858b82]">
          {mode === "register" ? "Already have an account?" : "New to Fieldnote?"}{" "}
          <button
            className="font-semibold text-[#536b56] hover:underline"
            onClick={() => {
              setMode((current) => (current === "login" ? "register" : "login"));
              setError("");
            }}
            type="button"
          >
            {mode === "register" ? "Sign in" : "Create an account"}
          </button>
        </p>
      </motion.section>
    </main>
  );
}
