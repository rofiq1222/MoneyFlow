
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/utils/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());

  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"error" | "success">("error");

  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getUser();

      if (data.user) {
        router.replace("/");
      } else {
        setCheckingSession(false);
      }
    }

    checkSession();
  }, [router, supabase]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setMessage("");

    try {
      if (isRegister) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        if (data.session) {
          router.replace("/");
          router.refresh();
        } else {
          setMessageType("success");
          setMessage(
            "Pendaftaran berhasil. Silakan periksa email untuk verifikasi akun sebelum login."
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        router.replace("/");
        router.refresh();
      }
    } catch (error) {
      setMessageType("error");

      const errorMessage =
        error instanceof Error ? error.message : "Terjadi kesalahan.";

      if (errorMessage.toLowerCase().includes("invalid login credentials")) {
        setMessage("Email atau password salah.");
      } else if (errorMessage.toLowerCase().includes("already registered")) {
        setMessage("Email ini sudah terdaftar. Silakan login.");
      } else if (errorMessage.toLowerCase().includes("password")) {
        setMessage("Password minimal 6 karakter.");
      } else {
        setMessage(errorMessage);
      }
    } finally {
      setLoading(false);
    }
  }

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-sm text-gray-500">Memeriksa sesi akun...</p>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-blue-700">MoneyFlow</h1>
          <p className="mt-2 text-sm text-gray-500">
            Personal Finance Tracker
          </p>
        </div>

        <h2 className="mb-2 text-2xl font-semibold text-gray-800">
          {isRegister ? "Buat Akun Baru" : "Selamat Datang"}
        </h2>

        <p className="mb-6 text-sm text-gray-500">
          {isRegister
            ? "Daftar akun untuk mulai mengelola keuangan pribadi."
            : "Login untuk mengakses dashboard keuangan kamu."}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-800 outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-800 outline-none focus:border-blue-500"
            />
          </div>

          {message && (
            <div
              className={`rounded-lg p-3 text-sm ${
                messageType === "success"
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading
              ? "Memproses..."
              : isRegister
                ? "Daftar Sekarang"
                : "Login"}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-gray-600">
          {isRegister ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister);
              setMessage("");
            }}
            className="font-semibold text-blue-600 hover:underline"
          >
            {isRegister ? "Login di sini" : "Daftar di sini"}
          </button>
        </div>

        <p className="mt-8 text-center text-xs text-gray-400">
          MoneyFlow Personal Finance Tracker
        </p>
      </div>
    </main>
  );
}
