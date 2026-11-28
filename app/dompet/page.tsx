
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

export default function DompetPage() {
  const supabase = createClient();

  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [name, setName] = useState("");
  const [balance, setBalance] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const formatRupiah = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);

  async function loadWallets() {
    setLoading(true);

    const { data, error } = await supabase
      .from("wallets")
      .select("id, name, balance")
      .order("created_at", { ascending: true });

    if (error) {
      alert("Gagal mengambil data dompet: " + error.message);
    } else {
      setWallets(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadWallets();
  }, []);

  async function addWallet(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!name.trim() || balance === "" || Number(balance) < 0) {
      alert("Lengkapi nama dan saldo awal dengan benar.");
      return;
    }

    setSaving(true);

    const { data: userData, error: userError } =
      await supabase.auth.getUser();

    if (userError || !userData.user) {
      alert("Sesi login tidak ditemukan. Silakan login kembali.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("wallets").insert({
      user_id: userData.user.id,
      name: name.trim(),
      balance: Number(balance),
    });

    if (error) {
      alert("Gagal menyimpan dompet: " + error.message);
    } else {
      setName("");
      setBalance("");
      await loadWallets();
      alert("Dompet berhasil ditambahkan!");
    }

    setSaving(false);
  }

  return (
    <main className="min-h-screen bg-[#f6f7fb] p-4 text-slate-800 md:p-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8">
          <p className="text-sm text-slate-500">MoneyFlow / Keuangan</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Dompet & Rekening
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola rekening dan saldo keuangan kamu.
          </p>
        </header>

        <section className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold">Tambah Dompet</h2>

          <form onSubmit={addWallet} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Nama Dompet / Rekening
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: BCA, BRI, Cash, DANA"
                required
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Saldo Awal (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                placeholder="Contoh: 1000000"
                required
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-8 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "+ Simpan Dompet"}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold">Daftar Dompet</h2>

          {loading ? (
            <p className="py-8 text-center text-slate-500">
              Memuat data...
            </p>
          ) : wallets.length === 0 ? (
            <p className="py-8 text-center text-slate-500">
              Belum ada dompet. Tambahkan rekening pertama kamu.
            </p>
          ) : (
            <div className="space-y-3">
              {wallets.map((wallet) => (
                <div
                  key={wallet.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 p-4"
                >
                  <div>
                    <p className="font-semibold">{wallet.name}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      Rekening / Dompet
                    </p>
                  </div>
                  <p className="font-bold text-slate-900">
                    {formatRupiah(Number(wallet.balance))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
