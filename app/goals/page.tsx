
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/utils/supabase/client";

type Goal = {
  id: string;
  user_id: string;
  name: string;
  target_amount: number;
  current_amount: number;
  target_date: string;
  created_at: string;
};

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

type Contribution = {
  id: string;
  user_id: string;
  goal_id: string;
  wallet_id: string;
  amount: number;
  contribution_date: string;
  created_at: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatDate = (date: string) =>
  new Date(date + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export default function GoalsPage() {
  const supabase = createClient();

  const [goals, setGoals] = useState<Goal[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [contributions, setContributions] = useState<Contribution[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingContributionId, setDeletingContributionId] =
    useState<string | null>(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [depositId, setDepositId] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<string[]>([]);

  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");

  const [depositAmount, setDepositAmount] = useState("");
  const [depositWalletId, setDepositWalletId] = useState("");

  async function loadGoals() {
    const { data, error } = await supabase
      .from("goals")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError("Gagal memuat tujuan: " + error.message);
      setGoals([]);
    } else {
      setGoals((data || []) as Goal[]);
    }
  }

  async function loadWallets() {
    const { data, error } = await supabase
      .from("wallets")
      .select("id, name, balance")
      .order("created_at", { ascending: true });

    if (error) {
      setError("Gagal memuat dompet: " + error.message);
      setWallets([]);
    } else {
      setWallets((data || []) as Wallet[]);
    }
  }

  async function loadContributions() {
    const { data, error } = await supabase
      .from("goal_contributions")
      .select(
        "id, user_id, goal_id, wallet_id, amount, contribution_date, created_at"
      )
      .order("contribution_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      setError("Gagal memuat riwayat setoran: " + error.message);
      setContributions([]);
    } else {
      setContributions((data || []) as Contribution[]);
    }
  }

  async function loadData() {
    setLoading(true);
    setError("");

    await Promise.all([
      loadGoals(),
      loadWallets(),
      loadContributions(),
    ]);

    setLoading(false);
  }

  useEffect(() => {
    loadData();
  }, []);

  function resetForm() {
    setName("");
    setTargetAmount("");
    setTargetDate("");
    setEditingId(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    const amount = Number(targetAmount);

    if (
      !name.trim() ||
      !targetAmount ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !targetDate
    ) {
      setError("Lengkapi nama, nominal target, dan tanggal tujuan.");
      return;
    }

    setSaving(true);

    if (editingId) {
      const { error } = await supabase
        .from("goals")
        .update({
          name: name.trim(),
          target_amount: amount,
          target_date: targetDate,
        })
        .eq("id", editingId);

      if (error) {
        setError("Gagal mengubah tujuan: " + error.message);
      } else {
        setMessage("Tujuan keuangan berhasil diperbarui.");
        resetForm();
        await loadGoals();
      }
    } else {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        setError("Silakan login kembali.");
        setSaving(false);
        return;
      }

      const { error } = await supabase.from("goals").insert({
        user_id: authData.user.id,
        name: name.trim(),
        target_amount: amount,
        current_amount: 0,
        target_date: targetDate,
      });

      if (error) {
        setError("Gagal menyimpan tujuan: " + error.message);
      } else {
        setMessage("Tujuan keuangan berhasil dibuat.");
        resetForm();
        await loadGoals();
      }
    }

    setSaving(false);
  }

  function startEdit(goal: Goal) {
    setEditingId(goal.id);
    setName(goal.name);
    setTargetAmount(String(goal.target_amount));
    setTargetDate(goal.target_date);
    setMessage("");
    setError("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteGoal(goal: Goal) {
    const confirmed = window.confirm(
      `Hapus tujuan "${goal.name}"? Seluruh riwayat setoran juga akan dihapus dan saldonya dikembalikan ke dompet sumber masing-masing.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setSaving(true);

    const { error } = await supabase
      .from("goals")
      .delete()
      .eq("id", goal.id);

    if (error) {
      setError("Gagal menghapus tujuan: " + error.message);
    } else {
      setMessage("Tujuan berhasil dihapus.");
      await loadData();
    }

    setSaving(false);
  }

  async function handleDeposit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    const amount = Number(depositAmount);
    const goal = goals.find((item) => item.id === depositId);
    const wallet = wallets.find((item) => item.id === depositWalletId);

    if (!goal) {
      setError("Tujuan keuangan tidak ditemukan.");
      return;
    }

    if (!wallet) {
      setError("Pilih dompet sumber dana terlebih dahulu.");
      return;
    }

    if (!depositAmount || !Number.isFinite(amount) || amount <= 0) {
      setError("Masukkan nominal setoran yang benar.");
      return;
    }

    if (amount > Number(wallet.balance)) {
      setError(
        `Saldo ${wallet.name} tidak mencukupi. Saldo tersedia ${formatRupiah(Number(wallet.balance))}.`
      );
      return;
    }

    setSaving(true);

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setError("Silakan login kembali.");
      setSaving(false);
      return;
    }

    const { error } = await supabase
      .from("goal_contributions")
      .insert({
        user_id: authData.user.id,
        goal_id: goal.id,
        wallet_id: wallet.id,
        amount,
      });

    if (error) {
      setError("Gagal menambahkan dana: " + error.message);
    } else {
      setMessage(
        `${formatRupiah(amount)} berhasil dialokasikan dari ${wallet.name} ke ${goal.name}.`
      );

      setDepositId(null);
      setDepositAmount("");
      setDepositWalletId("");

      await Promise.all([
        loadGoals(),
        loadWallets(),
        loadContributions(),
      ]);
    }

    setSaving(false);
  }

  async function deleteContribution(contribution: Contribution) {
    const wallet = wallets.find(
      (item) => item.id === contribution.wallet_id
    );

    const goal = goals.find(
      (item) => item.id === contribution.goal_id
    );

    const confirmed = window.confirm(
      `Hapus setoran ${formatRupiah(Number(contribution.amount))} dari ${goal?.name || "tujuan ini"}?\n\nSaldo ${wallet?.name || "dompet sumber"} akan dikembalikan dan dana terkumpul Goals akan dikurangi dengan nominal yang sama.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");
    setDeletingContributionId(contribution.id);

    const { error } = await supabase
      .from("goal_contributions")
      .delete()
      .eq("id", contribution.id);

    if (error) {
      setError("Gagal menghapus setoran: " + error.message);
    } else {
      setMessage(
        `Setoran ${formatRupiah(Number(contribution.amount))} berhasil dihapus. Saldo dompet sumber telah dikembalikan.`
      );

      await Promise.all([
        loadGoals(),
        loadWallets(),
        loadContributions(),
      ]);
    }

    setDeletingContributionId(null);
  }

  function toggleHistory(goalId: string) {
    setExpandedHistoryIds((current) =>
      current.includes(goalId)
        ? current.filter((id) => id !== goalId)
        : [...current, goalId]
    );
  }

  const totalTarget = goals.reduce(
    (sum, goal) => sum + Number(goal.target_amount),
    0
  );

  const totalCollected = goals.reduce(
    (sum, goal) => sum + Number(goal.current_amount),
    0
  );

  return (
    <main className="min-h-screen bg-[#f6f7fb] p-4 text-slate-800 md:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <a
            href="/"
            className="mb-4 inline-block text-sm font-medium text-blue-600 hover:text-blue-800"
          >
            ← Kembali ke Dashboard
          </a>

          <h1 className="text-2xl font-bold text-slate-900 md:text-3xl">
            Tujuan Keuangan
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Rencanakan dan pantau perjalanan menuju tujuan keuanganmu.
          </p>
        </header>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {/* RINGKASAN */}
        <div className="mb-6 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl bg-blue-600 p-5 text-white shadow-sm">
            <p className="text-sm text-blue-100">Total Tujuan</p>
            <h2 className="mt-3 text-3xl font-bold">{goals.length}</h2>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Target</p>
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              {formatRupiah(totalTarget)}
            </h2>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Dana Terkumpul</p>
            <h2 className="mt-3 text-xl font-bold text-green-600">
              {formatRupiah(totalCollected)}
            </h2>
          </div>
        </div>

        {/* FORM TUJUAN */}
        <section className="mb-8 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            {editingId ? "Edit Tujuan Keuangan" : "Buat Tujuan Baru"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Nama Tujuan
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Dana Darurat"
                className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                required
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Nominal Target (Rp)
                </label>
                <input
                  type="number"
                  min="1"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="10000000"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Target Tanggal
                </label>
                <input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Menyimpan..."
                  : editingId
                    ? "Simpan Perubahan"
                    : "+ Buat Tujuan"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-xl bg-slate-100 px-6 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-200"
                >
                  Batal Edit
                </button>
              )}
            </div>
          </form>
        </section>

        {/* DAFTAR TUJUAN */}
        <section>
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            Daftar Tujuan Keuangan
          </h2>

          {loading ? (
            <div className="rounded-2xl bg-white p-10 text-center text-slate-400">
              Memuat tujuan keuangan...
            </div>
          ) : goals.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-lg font-semibold text-slate-700">
                Belum ada tujuan keuangan
              </p>
              <p className="mt-2 text-sm text-slate-400">
                Buat tujuan pertamamu melalui formulir di atas.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {goals.map((goal) => {
                const target = Number(goal.target_amount);
                const collected = Number(goal.current_amount);

                const progress =
                  target > 0
                    ? Math.min(100, Math.max(0, (collected / target) * 100))
                    : 0;

                const completed = collected >= target;

                const goalContributions = contributions.filter(
                  (item) => item.goal_id === goal.id
                );

                const expanded = expandedHistoryIds.includes(goal.id);
                const visibleContributions = expanded
                  ? goalContributions
                  : goalContributions.slice(0, 3);

                return (
                  <div
                    key={goal.id}
                    className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"
                  >
                    <div className="mb-5 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {goal.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400">
                          Target: {formatDate(goal.target_date)}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          completed
                            ? "bg-green-100 text-green-700"
                            : "bg-blue-50 text-blue-700"
                        }`}
                      >
                        {completed ? "Tercapai" : "Berjalan"}
                      </span>
                    </div>

                    <div className="mb-2 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-400">
                          Dana terkumpul
                        </p>
                        <p className="mt-1 text-xl font-bold text-slate-900">
                          {formatRupiah(collected)}
                        </p>
                      </div>

                      <p className="text-sm font-bold text-blue-600">
                        {progress.toFixed(1)}%
                      </p>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          completed ? "bg-green-500" : "bg-blue-600"
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>

                    <div className="mt-3 flex justify-between text-xs text-slate-400">
                      <span>Target {formatRupiah(target)}</span>
                      <span>
                        Sisa {formatRupiah(Math.max(0, target - collected))}
                      </span>
                    </div>

                    {/* RIWAYAT SETORAN */}
                    <div className="mt-5 rounded-xl border border-slate-100 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="text-sm font-bold text-slate-800">
                          Riwayat Setoran
                        </h4>
                        <span className="text-xs text-slate-400">
                          {goalContributions.length} transaksi
                        </span>
                      </div>

                      {goalContributions.length === 0 ? (
                        <p className="py-3 text-center text-xs text-slate-400">
                          Belum ada riwayat setoran.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {visibleContributions.map((contribution) => {
                            const wallet = wallets.find(
                              (item) => item.id === contribution.wallet_id
                            );

                            return (
                              <div
                                key={contribution.id}
                                className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 last:border-0 last:pb-0"
                              >
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-800">
                                    {formatRupiah(
                                      Number(contribution.amount)
                                    )}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-400">
                                    {wallet?.name || "Dompet tidak ditemukan"}
                                    {" · "}
                                    {formatDate(
                                      contribution.contribution_date
                                    )}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  disabled={
                                    saving ||
                                    deletingContributionId !== null
                                  }
                                  onClick={() =>
                                    deleteContribution(contribution)
                                  }
                                  className="shrink-0 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                                >
                                  {deletingContributionId ===
                                  contribution.id
                                    ? "Menghapus..."
                                    : "Hapus"}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {goalContributions.length > 3 && (
                        <button
                          type="button"
                          onClick={() => toggleHistory(goal.id)}
                          className="mt-3 w-full rounded-lg bg-slate-50 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50"
                        >
                          {expanded
                            ? "Tampilkan Lebih Sedikit"
                            : `Lihat Semua (${goalContributions.length})`}
                        </button>
                      )}
                    </div>

                    {/* FORM TAMBAH DANA */}
                    {depositId === goal.id && (
                      <form
                        onSubmit={handleDeposit}
                        className="mt-5 rounded-xl bg-blue-50 p-4"
                      >
                        <h4 className="mb-4 text-sm font-bold text-blue-900">
                          Alokasikan Dana ke {goal.name}
                        </h4>

                        <div className="mb-4">
                          <label className="mb-2 block text-sm font-semibold text-blue-900">
                            Sumber Dompet
                          </label>

                          <select
                            value={depositWalletId}
                            onChange={(e) =>
                              setDepositWalletId(e.target.value)
                            }
                            className="w-full rounded-lg border border-blue-200 bg-white px-3 py-3 text-sm outline-none"
                            required
                          >
                            <option value="">Pilih dompet sumber dana</option>

                            {wallets.map((wallet) => (
                              <option key={wallet.id} value={wallet.id}>
                                {wallet.name} —{" "}
                                {formatRupiah(Number(wallet.balance))}
                              </option>
                            ))}
                          </select>

                          {wallets.length === 0 && (
                            <p className="mt-2 text-xs text-red-600">
                              Belum ada dompet. Tambahkan dompet terlebih
                              dahulu di menu Dompet & Rekening.
                            </p>
                          )}
                        </div>

                        {depositWalletId && (
                          <div className="mb-4 rounded-lg bg-white p-3">
                            <p className="text-xs text-slate-500">
                              Saldo tersedia
                            </p>
                            <p className="mt-1 font-bold text-slate-900">
                              {formatRupiah(
                                Number(
                                  wallets.find(
                                    (wallet) =>
                                      wallet.id === depositWalletId
                                  )?.balance || 0
                                )
                              )}
                            </p>
                          </div>
                        )}

                        <div>
                          <label className="mb-2 block text-sm font-semibold text-blue-900">
                            Nominal Alokasi (Rp)
                          </label>

                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={depositAmount}
                            onChange={(e) =>
                              setDepositAmount(e.target.value)
                            }
                            placeholder="Contoh: 500000"
                            className="w-full rounded-lg border border-blue-200 bg-white px-3 py-3 outline-none"
                            required
                          />
                        </div>

                        <p className="mt-3 text-xs text-blue-800">
                          Saldo dompet akan berkurang dan dana tujuan
                          bertambah. Alokasi ini bukan pengeluaran.
                        </p>

                        <div className="mt-4 flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={saving || wallets.length === 0}
                            className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                          >
                            {saving ? "Memproses..." : "Simpan Alokasi"}
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => {
                              setDepositId(null);
                              setDepositAmount("");
                              setDepositWalletId("");
                            }}
                            className="rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-slate-600"
                          >
                            Batal
                          </button>
                        </div>
                      </form>
                    )}

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setDepositId(goal.id);
                          setDepositAmount("");
                          setDepositWalletId("");
                          setError("");
                          setMessage("");
                        }}
                        className="rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-700 hover:bg-green-100"
                      >
                        + Tambah Dana
                      </button>

                      <button
                        type="button"
                        onClick={() => startEdit(goal)}
                        className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => deleteGoal(goal)}
                        className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                      >
                        Hapus
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <footer className="py-8 text-center text-xs text-slate-400">
          MoneyFlow · Personal Finance Tracker
        </footer>
      </div>
    </main>
  );
}
