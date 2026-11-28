
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/utils/supabase/client";

type Investment = {
  id: string;
  user_id: string;
  name: string;
  investment_type: string;
  invested_amount: number;
  current_value: number;
  purchase_date: string;
  notes: string | null;
  created_at: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const investmentTypes = [
  "Bitcoin",
  "Emas",
  "Saham",
  "Reksa Dana",
  "Obligasi",
  "Lainnya",
];

export default function InvestmentsPage() {
  const supabase = createClient();

  const [investments, setInvestments] = useState<Investment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [editingId, setEditingId] = useState<string | null>(null);

  const [investmentType, setInvestmentType] = useState("Bitcoin");
  const [investedAmount, setInvestedAmount] = useState("");
  const [currentValue, setCurrentValue] = useState("");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [notes, setNotes] = useState("");

  async function loadInvestments() {
    setLoading(true);
    setError("");

    const { data, error } = await supabase
      .from("investments")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      setError("Gagal memuat investasi: " + error.message);
      setInvestments([]);
    } else {
      setInvestments((data || []) as Investment[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    loadInvestments();
  }, []);

  function resetForm() {
    setEditingId(null);
    setInvestmentType("Bitcoin");
    setInvestedAmount("");
    setCurrentValue("");
    setPurchaseDate("");
    setNotes("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");
    setMessage("");

    const modal = Number(investedAmount);
    const nilaiSekarang = Number(currentValue);

    if (
      !investmentType.trim() ||
      !investedAmount ||
      !currentValue ||
      !purchaseDate ||
      !Number.isFinite(modal) ||
      !Number.isFinite(nilaiSekarang) ||
      modal <= 0 ||
      nilaiSekarang < 0
    ) {
      setError("Periksa kembali jenis investasi, modal, nilai sekarang, dan tanggal pembelian.");
      return;
    }

    setSaving(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
      }

      if (editingId) {
        const { error: updateError } = await supabase
          .from("investments")
          .update({
            name: investmentType.trim(),
            investment_type: investmentType.trim(),
            invested_amount: modal,
            current_value: nilaiSekarang,
            purchase_date: purchaseDate,
            notes: notes.trim() || null,
          })
          .eq("id", editingId)
          .eq("user_id", user.id);

        if (updateError) {
          throw updateError;
        }

        setMessage("Investasi berhasil diperbarui.");
      } else {
        const insertPayload = {
          user_id: user.id,
          name: investmentType.trim(),
          investment_type: investmentType.trim(),
          invested_amount: modal,
          current_value: nilaiSekarang,
          purchase_date: purchaseDate,
          notes: notes.trim() || null,
        };

        console.log("DATA INVESTASI TERKIRIM:", insertPayload);

        const { data, error: insertError } = await supabase
          .from("investments")
          .insert(insertPayload)
          .select();

        console.log("HASIL PENYIMPANAN INVESTASI:", data);
        console.log("ERROR PENYIMPANAN INVESTASI:", insertError);

        if (insertError) {
          throw insertError;
        }

        if (!data || data.length === 0) {
          throw new Error("Data belum berhasil dikonfirmasi oleh database.");
        }

        setMessage("Investasi berhasil ditambahkan.");
      }

      resetForm();
      await loadInvestments();
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error ? err.message : "Terjadi kesalahan yang tidak diketahui.";

      setError("Gagal menyimpan investasi: " + errorMessage);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item: Investment) {
    setEditingId(item.id);
    setInvestmentType(item.investment_type);
    setInvestedAmount(String(item.invested_amount));
    setCurrentValue(String(item.current_value));
    setPurchaseDate(item.purchase_date);
    setNotes(item.notes || "");
    setError("");
    setMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function deleteInvestment(item: Investment) {
    const confirmed = window.confirm(
      `Hapus investasi "${item.name || item.investment_type}"? Data ini akan dihapus permanen.`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    const { error } = await supabase
      .from("investments")
      .delete()
      .eq("id", item.id);

    if (error) {
      setError("Gagal menghapus investasi: " + error.message);
    } else {
      setMessage("Investasi berhasil dihapus.");

      if (editingId === item.id) {
        resetForm();
      }

      await loadInvestments();
    }
  }

  const totalModal = investments.reduce(
    (sum, item) => sum + Number(item.invested_amount),
    0
  );

  const totalNilai = investments.reduce(
    (sum, item) => sum + Number(item.current_value),
    0
  );

  const totalProfit = totalNilai - totalModal;
  const totalReturn =
    totalModal > 0 ? (totalProfit / totalModal) * 100 : 0;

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
            Investasi
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Pantau modal, nilai portofolio, dan perkembangan investasimu.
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

        <section className="mb-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Modal</p>
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              {formatRupiah(totalModal)}
            </h2>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Nilai Portofolio</p>
            <h2 className="mt-3 text-xl font-bold text-blue-600">
              {formatRupiah(totalNilai)}
            </h2>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Keuntungan / Kerugian
            </p>
            <h2 className={`mt-3 text-xl font-bold ${totalProfit >= 0 ? "text-green-600" : "text-red-600"}`}>
              {totalProfit > 0 ? "+" : ""}
              {formatRupiah(totalProfit)}
            </h2>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Return</p>
            <h2 className={`mt-3 text-xl font-bold ${totalReturn >= 0 ? "text-green-600" : "text-red-600"}`}>
              {totalReturn > 0 ? "+" : ""}
              {totalReturn.toFixed(2)}%
            </h2>
          </div>
        </section>

        <section className="mb-8 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            {editingId ? "Edit Investasi" : "Tambah Investasi Baru"}
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Jenis Investasi
              </label>

              <select
                value={investmentType}
                onChange={(e) => setInvestmentType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500"
                required
              >
                {investmentTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Modal Investasi (Rp)
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={investedAmount}
                  onChange={(e) => setInvestedAmount(e.target.value)}
                  placeholder="Contoh: 10000000"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Nilai Saat Ini (Rp)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                  placeholder="Contoh: 11000000"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Tanggal Pembelian
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Catatan (Opsional)
              </label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Pembelian Bitcoin melalui exchange..."
                rows={3}
                className="w-full rounded-xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500"
              />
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
                  : "+ Tambah Investasi"}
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

        <section>
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            Portofolio Investasi
          </h2>

          {loading ? (
            <div className="rounded-2xl bg-white p-10 text-center text-slate-400">
              Memuat data investasi...
            </div>
          ) : investments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-lg font-semibold text-slate-700">
                Belum ada investasi
              </p>
              <p className="mt-2 text-sm text-slate-400">
                Tambahkan investasi pertamamu melalui formulir di atas.
              </p>
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {investments.map((item) => {
                const modal = Number(item.invested_amount);
                const nilai = Number(item.current_value);
                const profit = nilai - modal;
                const percentage =
                  modal > 0 ? (profit / modal) * 100 : 0;
                const isProfit = profit >= 0;

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"
                  >
                    <div className="mb-5 flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">
                          {item.name || item.investment_type}
                        </h3>
                        <p className="mt-1 text-xs text-slate-400">
                          Pembelian:{" "}
                          {new Date(
                            item.purchase_date + "T00:00:00"
                          ).toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                          })}
                        </p>
                      </div>

                      <span className={`rounded-full px-3 py-1 text-xs font-semibold ${isProfit ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                        {isProfit ? "Untung" : "Rugi"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-xs text-slate-400">Modal</p>
                        <p className="mt-1 font-bold text-slate-800">
                          {formatRupiah(modal)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">
                          Nilai Saat Ini
                        </p>
                        <p className="mt-1 font-bold text-slate-800">
                          {formatRupiah(nilai)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 rounded-xl bg-slate-50 p-4">
                      <p className="text-xs text-slate-500">
                        Keuntungan / Kerugian
                      </p>
                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                        <p className={`text-lg font-bold ${isProfit ? "text-green-600" : "text-red-600"}`}>
                          {profit > 0 ? "+" : ""}
                          {formatRupiah(profit)}
                        </p>
                        <p className={`text-sm font-semibold ${isProfit ? "text-green-600" : "text-red-600"}`}>
                          {percentage > 0 ? "+" : ""}
                          {percentage.toFixed(2)}%
                        </p>
                      </div>
                    </div>

                    {item.notes && (
                      <div className="mt-4">
                        <p className="text-xs text-slate-400">Catatan</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">
                          {item.notes}
                        </p>
                      </div>
                    )}

                    <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded-lg bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteInvestment(item)}
                        className="rounded-lg bg-red-50 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                      >
                        Hapus
                      </button>
                    </div>
                  </article>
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
