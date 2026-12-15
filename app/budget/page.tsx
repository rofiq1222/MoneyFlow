
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/utils/supabase/client";

type Budget = {
  id: string;
  name: string;
  category: string;
  amount: number;
};

type BudgetPeriod = {
  id: string;
  budget_id: string;
  amount: number;
  start_date: string;
  end_date: string;
  created_at: string;
};

type Transaction = {
  category: string;
  amount: number;
  transaction_date: string;
  type: string;
};

type BudgetSummary = {
  budget: Budget;
  period: BudgetPeriod;
  spent: number;
  limit: number;
  remaining: number;
  percentage: number;
};

const categories = [
  "Makanan",
  "Transportasi",
  "Kebutuhan",
  "Tagihan",
  "Hiburan",
  "Investasi",
  "Lainnya",
];

function getToday() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatRupiah(value: number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string) {
  return new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function BudgetPage() {
  const supabase = createClient();

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [periods, setPeriods] = useState<BudgetPeriod[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Makanan");
  const [amount, setAmount] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [editingBudgetId, setEditingBudgetId] = useState<string | null>(null);

  const [nextBudgetId, setNextBudgetId] = useState("");
  const [nextStartDate, setNextStartDate] = useState("");
  const [nextEndDate, setNextEndDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [expandedHistory, setExpandedHistory] = useState<string[]>([]);

  // Tanggal hari ini baru dibaca setelah komponen dimuat.
  // Ini mencegah error prerender Next.js.
  const [today, setToday] = useState("");

  async function loadData() {
    setLoading(true);

    const [budgetResult, periodResult, transactionResult] =
      await Promise.all([
        supabase
          .from("budgets")
          .select("id, name, category, amount")
          .order("created_at", { ascending: false }),

        supabase
          .from("budget_periods")
          .select("*")
          .order("start_date", { ascending: false }),

        supabase
          .from("transactions")
          .select("category, amount, transaction_date, type")
          .eq("type", "expense"),
      ]);

    if (budgetResult.error) {
      setMessage("Gagal memuat anggaran: " + budgetResult.error.message);
      setLoading(false);
      return;
    }

    if (periodResult.error) {
      setMessage("Gagal memuat periode: " + periodResult.error.message);
      setLoading(false);
      return;
    }

    if (transactionResult.error) {
      setMessage("Gagal memuat transaksi: " + transactionResult.error.message);
      setLoading(false);
      return;
    }

    setBudgets((budgetResult.data || []) as Budget[]);
    setPeriods((periodResult.data || []) as BudgetPeriod[]);
    setTransactions((transactionResult.data || []) as Transaction[]);

    setLoading(false);
  }

  useEffect(() => {
    setToday(getToday());
    loadData();
  }, []);

  function getBudgetPeriods(budgetId: string) {
    return periods
      .filter((period) => period.budget_id === budgetId)
      .sort((a, b) => b.start_date.localeCompare(a.start_date));
  }

  function getSpent(period: BudgetPeriod) {
    const budget = budgets.find((item) => item.id === period.budget_id);

    return transactions
      .filter(
        (transaction) =>
          transaction.category === budget?.category &&
          transaction.transaction_date >= period.start_date &&
          transaction.transaction_date <= period.end_date
      )
      .reduce((total, transaction) => total + Number(transaction.amount), 0);
  }

  function getPercentage(spent: number, limit: number) {
    if (limit <= 0) return 0;
    return (spent / limit) * 100;
  }

  function getStatus(period: BudgetPeriod) {
    if (!today) return "Memuat...";

    if (today < period.start_date) return "Akan Datang";
    if (today > period.end_date) return "Selesai";

    const percentage = getPercentage(
      getSpent(period),
      Number(period.amount)
    );

    if (percentage >= 100) return "Melebihi Anggaran";
    if (percentage >= 90) return "Hampir Habis";
    if (percentage >= 75) return "Waspada";

    return "Aman";
  }

  function getStatusStyle(status: string) {
    if (status === "Aman" || status === "Akan Datang") {
      return "bg-green-100 text-green-700";
    }

    if (status === "Waspada") {
      return "bg-yellow-100 text-yellow-700";
    }

    if (status === "Hampir Habis") {
      return "bg-orange-100 text-orange-700";
    }

    if (status === "Selesai" || status === "Memuat...") {
      return "bg-gray-100 text-gray-600";
    }

    return "bg-red-100 text-red-700";
  }

  function getProgressColor(percentage: number) {
    if (percentage >= 100) return "bg-red-500";
    if (percentage >= 90) return "bg-orange-500";
    if (percentage >= 75) return "bg-yellow-500";
    return "bg-green-500";
  }

  function resetForm() {
    setEditingBudgetId(null);
    setName("");
    setCategory("Makanan");
    setAmount("");
    setStartDate("");
    setEndDate("");
  }

  function startEditBudget(budget: Budget) {
    const latestPeriod = getBudgetPeriods(budget.id)[0];

    if (!latestPeriod) {
      setMessage("Periode anggaran tidak ditemukan.");
      return;
    }

    setEditingBudgetId(budget.id);
    setName(budget.name);
    setCategory(budget.category);
    setAmount(String(latestPeriod.amount));
    setMessage("");
    setNextBudgetId("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleBudgetSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const numericAmount = Number(amount);

    if (!name.trim() || !numericAmount || numericAmount <= 0) {
      setMessage("Lengkapi nama dan nominal anggaran dengan benar.");
      return;
    }

    if (!editingBudgetId && (!startDate || !endDate)) {
      setMessage("Tentukan tanggal mulai dan tanggal berakhir.");
      return;
    }

    if (!editingBudgetId && endDate < startDate) {
      setMessage("Tanggal berakhir tidak boleh sebelum tanggal mulai.");
      return;
    }

    setSaving(true);
    setMessage("");

    const { data: authData, error: authError } =
      await supabase.auth.getUser();

    if (authError || !authData.user) {
      setMessage("Silakan login terlebih dahulu.");
      setSaving(false);
      return;
    }

    // MODE EDIT
    
    if (editingBudgetId) {
      const latestPeriod = getBudgetPeriods(editingBudgetId)[0];

      if (!latestPeriod) {
        setMessage("Periode anggaran tidak ditemukan.");
        setSaving(false);
        return;
      }

      // Update nama saja pada data utama.
      // Nominal dan kategori di tabel budgets tidak diubah.
      const { error: budgetError } = await supabase
        .from("budgets")
        .update({
          name: name.trim(),
        })
        .eq("id", editingBudgetId);

      if (budgetError) {
        setMessage("Gagal mengubah anggaran: " + budgetError.message);
        setSaving(false);
        return;
      }

      // Update nominal hanya pada periode terbaru.
      const { error: periodError } = await supabase
        .from("budget_periods")
        .update({
          amount: numericAmount,
        })
        .eq("id", latestPeriod.id);

      if (periodError) {
        setMessage(
          "Nama anggaran berhasil diubah, tetapi nominal periode gagal diperbarui: " +
            periodError.message
        );
        await loadData();
        setSaving(false);
        return;
      }

      resetForm();
      setMessage(
        "Anggaran berhasil diperbarui. Nominal periode terbaru telah diubah dan riwayat periode lama tetap dipertahankan."
      );

      await loadData();
      setSaving(false);
      return;
    }


    // MODE TAMBAH ANGGARAN
    const { data: newBudget, error: budgetError } = await supabase
      .from("budgets")
      .insert({
        user_id: authData.user.id,
        name: name.trim(),
        category,
        amount: numericAmount,
        start_date: startDate,
        end_date: endDate,
      })
      .select("id")
      .single();

    if (budgetError || !newBudget) {
      setMessage(
        "Gagal menyimpan anggaran: " +
          (budgetError?.message || "Data anggaran tidak ditemukan.")
      );
      setSaving(false);
      return;
    }

    const { error: periodError } = await supabase
      .from("budget_periods")
      .insert({
        budget_id: newBudget.id,
        user_id: authData.user.id,
        amount: numericAmount,
        start_date: startDate,
        end_date: endDate,
      });

    if (periodError) {
      await supabase.from("budgets").delete().eq("id", newBudget.id);

      setMessage("Gagal membuat periode pertama: " + periodError.message);
      setSaving(false);
      return;
    }

    resetForm();
    setMessage("Anggaran dan periode pertama berhasil dibuat.");

    await loadData();
    setSaving(false);
  }

  async function deleteBudget(budget: Budget) {
    const confirmed = window.confirm(
      `Hapus anggaran "${budget.name}" beserta seluruh riwayat periodenya?`
    );

    if (!confirmed) return;

    setSaving(true);
    setMessage("");

    const { error } = await supabase
      .from("budgets")
      .delete()
      .eq("id", budget.id);

    if (error) {
      setMessage("Gagal menghapus anggaran: " + error.message);
      setSaving(false);
      return;
    }

    if (editingBudgetId === budget.id) {
      resetForm();
    }

    setMessage("Anggaran berhasil dihapus beserta riwayat periodenya.");

    await loadData();
    setSaving(false);
  }

  function openNextPeriod(budget: Budget) {
    setNextBudgetId(budget.id);
    setNextStartDate("");
    setNextEndDate("");
    setMessage("");
    setEditingBudgetId(null);
  }

  async function createNextPeriod(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const budget = budgets.find((item) => item.id === nextBudgetId);
    const previousPeriod = getBudgetPeriods(nextBudgetId)[0];

    if (!budget || !previousPeriod) {
      setMessage("Data anggaran tidak ditemukan.");
      return;
    }

    if (!nextStartDate || !nextEndDate) {
      setMessage("Tentukan tanggal mulai dan berakhir.");
      return;
    }

    if (nextEndDate < nextStartDate) {
      setMessage("Tanggal berakhir tidak boleh sebelum tanggal mulai.");
      return;
    }

    if (nextStartDate <= previousPeriod.end_date) {
      setMessage(
        "Tanggal mulai periode baru harus setelah periode sebelumnya berakhir."
      );
      return;
    }

    setSaving(true);
    setMessage("");

    const { data: authData } = await supabase.auth.getUser();

    if (!authData.user) {
      setMessage("Silakan login terlebih dahulu.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("budget_periods").insert({
      budget_id: budget.id,
      user_id: authData.user.id,
      amount: previousPeriod.amount,
      start_date: nextStartDate,
      end_date: nextEndDate,
    });

    if (error) {
      setMessage("Gagal membuat periode baru: " + error.message);
      setSaving(false);
      return;
    }

    setNextBudgetId("");
    setNextStartDate("");
    setNextEndDate("");
    setMessage("Periode berikutnya berhasil dibuat.");

    await loadData();
    setSaving(false);
  }

  function toggleHistory(budgetId: string) {
    setExpandedHistory((current) =>
      current.includes(budgetId)
        ? current.filter((id) => id !== budgetId)
        : [...current, budgetId]
    );
  }

  // RINGKASAN ANGGARAN AKTIF
  // Ringkasan baru dihitung setelah tanggal hari ini tersedia.
  const activeSummaries: BudgetSummary[] = !today
    ? []
    : budgets.flatMap((budget) => {
        const activePeriod = getBudgetPeriods(budget.id).find(
          (period) =>
            today >= period.start_date && today <= period.end_date
        );

        if (!activePeriod) return [];

        const spent = getSpent(activePeriod);
        const limit = Number(activePeriod.amount);

        return [
          {
            budget,
            period: activePeriod,
            spent,
            limit,
            remaining: limit - spent,
            percentage: getPercentage(spent, limit),
          },
        ];
      });

  const totalActiveLimit = activeSummaries.reduce(
    (total, item) => total + item.limit,
    0
  );

  const totalActiveSpent = activeSummaries.reduce(
    (total, item) => total + item.spent,
    0
  );

  const totalActiveRemaining = totalActiveLimit - totalActiveSpent;

  const totalActivePercentage = getPercentage(
    totalActiveSpent,
    totalActiveLimit
  );

  const warningCount = activeSummaries.filter(
    (item) => item.percentage >= 75
  ).length;

  // ANALISIS PENGELUARAN PER KATEGORI
  const categoryAnalysis = categories
    .map((item) => {
      const related = activeSummaries.filter(
        (summary) => summary.budget.category === item
      );

      const limit = related.reduce(
        (total, summary) => total + summary.limit,
        0
      );

      const spent = related.reduce(
        (total, summary) => total + summary.spent,
        0
      );

      return {
        category: item,
        limit,
        spent,
        percentage: getPercentage(spent, limit),
      };
    })
    .filter((item) => item.limit > 0)
    .sort((a, b) => b.spent - a.spent);

  const highestCategory = categoryAnalysis[0];

  const exceededBudgets = activeSummaries.filter(
    (item) => item.percentage >= 100
  );

  const almostBudgets = activeSummaries.filter(
    (item) => item.percentage >= 90 && item.percentage < 100
  );

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-800 md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Anggaran Pintar</h1>
          <p className="mt-2 text-gray-500">
            Pantau penggunaan anggaran, kendalikan pengeluaran, dan
            evaluasi kondisi keuangan setiap periode.
          </p>
        </div>

        {/* RINGKASAN ANGGARAN */}
        <section className="mb-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">
              Ringkasan Anggaran Aktif
            </h2>
            <span className="text-xs text-gray-500">
              {today ? `${activeSummaries.length} anggaran aktif` : "Memuat..."}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Anggaran</p>
              <p className="mt-2 text-xl font-bold">
                {formatRupiah(totalActiveLimit)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Pengeluaran</p>
              <p className="mt-2 text-xl font-bold text-orange-600">
                {formatRupiah(totalActiveSpent)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Sisa Anggaran</p>
              <p
                className={`mt-2 text-xl font-bold ${
                  totalActiveRemaining < 0
                    ? "text-red-600"
                    : "text-green-600"
                }`}
              >
                {formatRupiah(totalActiveRemaining)}
              </p>
            </div>

            <div className="rounded-xl bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Penggunaan Anggaran</p>
              <p className="mt-2 text-xl font-bold">
                {Math.round(totalActivePercentage)}%
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className={`h-full rounded-full ${getProgressColor(
                    totalActivePercentage
                  )}`}
                  style={{
                    width: `${Math.min(totalActivePercentage, 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* PERINGATAN PINTAR */}
        {!loading && today && activeSummaries.length > 0 && (
          <section className="mb-8 space-y-3">
            {exceededBudgets.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4">
                <div className="font-semibold text-red-700">
                  Anggaran terlampaui!
                </div>
                <p className="mt-1 text-sm text-red-700">
                  {exceededBudgets.map((item) => item.budget.name).join(", ")}{" "}
                  sudah mencapai atau melewati batas anggaran.
                </p>
              </div>
            )}

            {almostBudgets.length > 0 && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
                <div className="font-semibold text-orange-700">
                  Hampir mencapai batas anggaran
                </div>
                <p className="mt-1 text-sm text-orange-700">
                  {almostBudgets.map((item) => item.budget.name).join(", ")}{" "}
                  sudah menggunakan minimal 90% anggarannya.
                </p>
              </div>
            )}

            {warningCount > 0 &&
              exceededBudgets.length === 0 &&
              almostBudgets.length === 0 && (
                <div className="rounded-xl border border-yellow-200 bg-yellow-50 p-4">
                  <div className="font-semibold text-yellow-800">
                    Mulai perhatikan pengeluaran
                  </div>
                  <p className="mt-1 text-sm text-yellow-800">
                    Ada {warningCount} anggaran yang sudah menggunakan
                    minimal 75% dari batasnya.
                  </p>
                </div>
              )}

            {warningCount === 0 && (
              <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                <div className="font-semibold text-green-700">
                  Penggunaan anggaran masih terkendali
                </div>
                <p className="mt-1 text-sm text-green-700">
                  Semua anggaran aktif masih berada di bawah batas
                  peringatan 75%.
                </p>
              </div>
            )}
          </section>
        )}

        {/* ANALISIS KATEGORI */}
        {!loading && today && (
          <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">
              Analisis Pengeluaran per Kategori
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              Perbandingan pengeluaran dengan anggaran aktif setiap kategori.
            </p>

            {categoryAnalysis.length === 0 ? (
              <p className="mt-5 text-sm text-gray-500">
                Belum ada anggaran aktif untuk dianalisis.
              </p>
            ) : (
              <div className="mt-5 space-y-5">
                {categoryAnalysis.map((item) => (
                  <div key={item.category}>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{item.category}</p>
                        <p className="text-xs text-gray-500">
                          {formatRupiah(item.spent)} dari{" "}
                          {formatRupiah(item.limit)}
                        </p>
                      </div>

                      <span
                        className={`text-sm font-semibold ${
                          item.percentage >= 100
                            ? "text-red-600"
                            : item.percentage >= 90
                              ? "text-orange-600"
                              : item.percentage >= 75
                                ? "text-yellow-600"
                                : "text-green-600"
                        }`}
                      >
                        {Math.round(item.percentage)}%
                      </span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-full rounded-full ${getProgressColor(
                          item.percentage
                        )}`}
                        style={{
                          width: `${Math.min(item.percentage, 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {highestCategory && (
              <div className="mt-6 rounded-lg bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Pengeluaran terbesar
                </p>
                <p className="mt-1 text-lg font-bold">
                  {highestCategory.category}
                </p>
                <p className="text-sm text-gray-600">
                  {formatRupiah(highestCategory.spent)} pada periode aktif.
                </p>
              </div>
            )}
          </section>
        )}

        {/* FORM ANGGARAN */}
        <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-xl font-semibold">
            {editingBudgetId ? "Edit Anggaran" : "Buat Anggaran Baru"}
          </h2>

          {editingBudgetId && (
            <p className="mb-4 rounded-lg bg-yellow-50 p-3 text-sm text-yellow-800">
              Mode edit: perubahan nominal hanya berlaku pada periode terbaru.
              Riwayat nominal periode lama tetap dipertahankan. Kategori tidak
              dapat diubah agar perhitungan riwayat tetap konsisten.
            </p>
          )}

          <form
            onSubmit={handleBudgetSubmit}
            className="grid gap-4 md:grid-cols-2"
          >
            <div>
              <label className="mb-2 block text-sm font-medium">
                Nama Anggaran
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Anggaran Makan"
                className="w-full rounded-lg border p-3"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={!!editingBudgetId}
                className="w-full rounded-lg border bg-white p-3 disabled:bg-gray-100 disabled:text-gray-500"
              >
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Nominal Anggaran (Rp)
              </label>
              <input
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1500000"
                className="w-full rounded-lg border p-3"
                required
              />
            </div>

            {!editingBudgetId && (
              <>
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border p-3"
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Tanggal Berakhir
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-lg border p-3"
                    required
                  />
                </div>
              </>
            )}

            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="flex-1 rounded-lg bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? "Menyimpan..."
                  : editingBudgetId
                    ? "Simpan Perubahan"
                    : "+ Buat Anggaran"}
              </button>

              {editingBudgetId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border px-4 py-3 hover:bg-gray-50"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        </section>

        {message && (
          <div className="mb-6 rounded-lg bg-blue-50 p-4 text-sm text-blue-700">
            {message}
          </div>
        )}

        {/* FORM PERIODE BERIKUTNYA */}
        {nextBudgetId && (
          <section className="mb-8 rounded-2xl border border-blue-200 bg-blue-50 p-6">
            <h2 className="text-xl font-semibold">
              Buat Periode Berikutnya
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Nominal anggaran akan mengikuti periode sebelumnya.
            </p>

            <form
              onSubmit={createNextPeriod}
              className="mt-5 grid gap-4 md:grid-cols-2"
            >
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Tanggal Mulai Periode Baru
                </label>
                <input
                  type="date"
                  value={nextStartDate}
                  onChange={(e) => setNextStartDate(e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Tanggal Berakhir
                </label>
                <input
                  type="date"
                  min={nextStartDate || undefined}
                  value={nextEndDate}
                  onChange={(e) => setNextEndDate(e.target.value)}
                  className="w-full rounded-lg border bg-white p-3"
                  required
                />
              </div>

              <div className="flex flex-wrap gap-3 md:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : "Simpan Periode"}
                </button>

                <button
                  type="button"
                  onClick={() => setNextBudgetId("")}
                  className="rounded-lg border bg-white px-5 py-3"
                >
                  Batal
                </button>
              </div>
            </form>
          </section>
        )}

        {/* DAFTAR ANGGARAN */}
        <section>
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Daftar Anggaran</h2>
            <button
              onClick={loadData}
              disabled={loading}
              className="rounded-lg border bg-white px-4 py-2 text-sm hover:bg-gray-100 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-10 text-center text-gray-500">
              Memuat data anggaran...
            </p>
          ) : budgets.length === 0 ? (
            <div className="rounded-xl bg-white p-10 text-center shadow-sm">
              <p className="font-medium">Belum ada anggaran.</p>
              <p className="mt-2 text-sm text-gray-500">
                Silakan buat anggaran pertama melalui formulir di atas.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {budgets.map((budget) => {
                const budgetPeriods = getBudgetPeriods(budget.id);
                const latestPeriod = budgetPeriods[0];
                const historyOpen = expandedHistory.includes(budget.id);

                if (!latestPeriod) return null;

                const spent = getSpent(latestPeriod);
                const limit = Number(latestPeriod.amount);
                const remaining = limit - spent;
                const percentage = getPercentage(spent, limit);
                const progress = Math.min(percentage, 100);
                const status = getStatus(latestPeriod);

                return (
                  <article
                    key={budget.id}
                    className="rounded-xl bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-semibold">
                          {budget.name}
                        </h3>
                        <p className="mt-1 text-sm text-gray-500">
                          {budget.category}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${getStatusStyle(
                          status
                        )}`}
                      >
                        {status}
                      </span>
                    </div>

                    <div className="mt-5">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-500">
                          Penggunaan anggaran
                        </span>
                        <span className="font-semibold">
                          {Math.round(percentage)}%
                        </span>
                      </div>

                      <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full rounded-full ${getProgressColor(
                            percentage
                          )}`}
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div>
                        <p className="text-xs text-gray-500">Pengeluaran</p>
                        <p className="mt-1 font-semibold">
                          {formatRupiah(spent)}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500">Sisa Anggaran</p>
                        <p
                          className={`mt-1 font-semibold ${
                            remaining < 0
                              ? "text-red-600"
                              : "text-green-600"
                          }`}
                        >
                          {formatRupiah(remaining)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 border-t pt-4">
                      <p className="text-sm text-gray-500">
                        Batas anggaran: {formatRupiah(limit)}
                      </p>
                      <p className="mt-1 text-xs text-gray-400">
                        {formatDate(latestPeriod.start_date)} –{" "}
                        {formatDate(latestPeriod.end_date)}
                      </p>
                    </div>

                    {status === "Selesai" && (
                      <button
                        onClick={() => openNextPeriod(budget)}
                        className="mt-4 w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white hover:bg-blue-700"
                      >
                        + Buat Periode Berikutnya
                      </button>
                    )}

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        onClick={() => startEditBudget(budget)}
                        disabled={saving}
                        className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                      >
                        Edit Anggaran
                      </button>

                      <button
                        onClick={() => deleteBudget(budget)}
                        disabled={saving}
                        className="rounded-lg border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Hapus Anggaran
                      </button>
                    </div>

                    <button
                      onClick={() => toggleHistory(budget.id)}
                      className="mt-3 w-full rounded-lg border px-4 py-3 text-sm font-medium hover:bg-gray-50"
                    >
                      {historyOpen ? "Tutup Riwayat" : "Lihat Riwayat"} (
                      {budgetPeriods.length} periode)
                    </button>

                    {historyOpen && (
                      <div className="mt-4 space-y-3">
                        {budgetPeriods.map((period, index) => {
                          const periodSpent = getSpent(period);

                          return (
                            <div
                              key={period.id}
                              className="rounded-lg bg-gray-50 p-3"
                            >
                              <div className="flex justify-between gap-2">
                                <p className="text-sm font-medium">
                                  Periode {budgetPeriods.length - index}
                                </p>
                                <p className="text-xs text-gray-500">
                                  {getStatus(period)}
                                </p>
                              </div>

                              <p className="mt-1 text-xs text-gray-500">
                                {formatDate(period.start_date)} –{" "}
                                {formatDate(period.end_date)}
                              </p>

                              <div className="mt-2 flex justify-between text-sm">
                                <span className="text-gray-500">Terpakai</span>
                                <span className="font-medium">
                                  {formatRupiah(periodSpent)}
                                </span>
                              </div>

                              <div className="mt-1 flex justify-between text-sm">
                                <span className="text-gray-500">
                                  Batas anggaran
                                </span>
                                <span className="font-medium">
                                  {formatRupiah(Number(period.amount))}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
