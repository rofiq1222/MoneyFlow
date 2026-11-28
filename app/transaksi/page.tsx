
"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

type Transaction = {
  id: string;
  transaction_date: string;
  type: "income" | "expense" | "transfer";
  description: string;
  category: string;
  amount: number;
  wallet_id: string;
  to_wallet_id: string | null;
};

type TransactionType = "Pemasukan" | "Pengeluaran" | "Transfer";
type FilterType = "all" | "income" | "expense" | "transfer";

export default function TransactionPage() {
  const supabase = createClient();

  const [type, setType] = useState<TransactionType>("Pengeluaran");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [walletId, setWalletId] = useState("");
  const [toWalletId, setToWalletId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Filter transaksi
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState<FilterType>("all");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterWallet, setFilterWallet] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const formatRupiah = (value: number) =>
    new Intl.NumberFormat("id-ID", {
      style: "currency",
      currency: "IDR",
      maximumFractionDigits: 0,
    }).format(value);

  function getWalletName(id: string | null) {
    return wallets.find((wallet) => wallet.id === id)?.name || "Dompet";
  }

  async function loadData() {
    setLoading(true);

    const { data: walletData, error: walletError } = await supabase
      .from("wallets")
      .select("id, name, balance")
      .order("created_at", { ascending: true });

    if (walletError) {
      alert("Gagal mengambil dompet: " + walletError.message);
      setLoading(false);
      return;
    }

    const availableWallets = walletData || [];
    setWallets(availableWallets);

    const selectedSource = availableWallets.some(
      (wallet) => wallet.id === walletId
    )
      ? walletId
      : availableWallets[0]?.id || "";

    setWalletId(selectedSource);

    setToWalletId((previous) => {
      if (
        previous &&
        previous !== selectedSource &&
        availableWallets.some((wallet) => wallet.id === previous)
      ) {
        return previous;
      }

      return (
        availableWallets.find(
          (wallet) => wallet.id !== selectedSource
        )?.id || ""
      );
    });

    const { data: transactionData, error: transactionError } =
      await supabase
        .from("transactions")
        .select(
          "id, transaction_date, type, description, category, amount, wallet_id, to_wallet_id"
        )
        .order("transaction_date", { ascending: false });

    if (transactionError) {
      alert("Gagal mengambil transaksi: " + transactionError.message);
    } else {
      setTransactions((transactionData || []) as Transaction[]);
    }

    setLoading(false);
  }

  useEffect(() => {
    setDate(new Date().toISOString().slice(0, 10));
    loadData();
  }, []);

  function resetForm() {
    setEditingId(null);
    setType("Pengeluaran");
    setName("");
    setCategory("");
    setAmount("");
    setDate(new Date().toISOString().slice(0, 10));
    setToWalletId(
      wallets.find((wallet) => wallet.id !== walletId)?.id || ""
    );
  }

  function editTransaction(item: Transaction) {
    setEditingId(item.id);

    setType(
      item.type === "income"
        ? "Pemasukan"
        : item.type === "expense"
          ? "Pengeluaran"
          : "Transfer"
    );

    setName(item.description);
    setCategory(item.category);
    setAmount(String(item.amount));
    setDate(item.transaction_date);
    setWalletId(item.wallet_id);
    setToWalletId(item.to_wallet_id || "");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveTransaction(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (
      !name.trim() ||
      !amount ||
      Number(amount) <= 0 ||
      !walletId ||
      !date
    ) {
      alert("Lengkapi semua data transaksi dengan benar.");
      return;
    }

    if (type === "Transfer" && !toWalletId) {
      alert("Pilih dompet tujuan transfer.");
      return;
    }

    if (type === "Transfer" && walletId === toWalletId) {
      alert("Dompet asal dan tujuan tidak boleh sama.");
      return;
    }

    if (type !== "Transfer" && !category) {
      alert("Pilih kategori transaksi.");
      return;
    }

    setSaving(true);

    const transactionType =
      type === "Pemasukan"
        ? "income"
        : type === "Pengeluaran"
          ? "expense"
          : "transfer";

    const transactionData = {
      wallet_id: walletId,
      to_wallet_id: type === "Transfer" ? toWalletId : null,
      type: transactionType,
      amount: Number(amount),
      category: type === "Transfer" ? "Transfer" : category,
      description: name.trim(),
      transaction_date: date,
    };

    let error;

    if (editingId) {
      const result = await supabase
        .from("transactions")
        .update(transactionData)
        .eq("id", editingId);

      error = result.error;
    } else {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError || !userData.user) {
        alert("Sesi login tidak ditemukan. Silakan login kembali.");
        setSaving(false);
        return;
      }

      const result = await supabase.from("transactions").insert({
        ...transactionData,
        user_id: userData.user.id,
      });

      error = result.error;
    }

    if (error) {
      alert(
        (editingId
          ? "Gagal mengubah transaksi: "
          : "Gagal menyimpan transaksi: ") + error.message
      );
    } else {
      const wasEditing = Boolean(editingId);

      resetForm();
      await loadData();

      alert(
        wasEditing
          ? "Transaksi berhasil diperbarui! Saldo dompet ikut disesuaikan."
          : type === "Transfer"
            ? "Transfer berhasil disimpan!"
            : "Transaksi berhasil disimpan!"
      );
    }

    setSaving(false);
  }

  async function deleteTransaction(item: Transaction) {
    const confirmed = window.confirm(
      `Yakin ingin menghapus transaksi "${item.description}" sebesar ${formatRupiah(
        Number(item.amount)
      )}?`
    );

    if (!confirmed) return;

    setDeletingId(item.id);

    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", item.id);

    if (error) {
      alert("Gagal menghapus transaksi: " + error.message);
    } else {
      if (editingId === item.id) resetForm();

      await loadData();
      alert("Transaksi berhasil dihapus dan saldo dompet diperbarui.");
    }

    setDeletingId(null);
  }

  // Ringkasan seluruh transaksi
  const totalIncome = transactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalExpense = transactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  // Daftar kategori yang tersedia
  const categories = Array.from(
    new Set(transactions.map((item) => item.category).filter(Boolean))
  ).sort();

  // Proses pencarian dan filter
  const filteredTransactions = transactions.filter((item) => {
    const keyword = search.toLowerCase().trim();

    const matchesSearch =
      !keyword ||
      item.description.toLowerCase().includes(keyword) ||
      item.category.toLowerCase().includes(keyword) ||
      getWalletName(item.wallet_id).toLowerCase().includes(keyword) ||
      getWalletName(item.to_wallet_id).toLowerCase().includes(keyword);

    const matchesType =
      filterType === "all" || item.type === filterType;

    const matchesCategory =
      !filterCategory || item.category === filterCategory;

    const matchesWallet =
      !filterWallet ||
      item.wallet_id === filterWallet ||
      item.to_wallet_id === filterWallet;

    const matchesStartDate =
      !startDate || item.transaction_date >= startDate;

    const matchesEndDate =
      !endDate || item.transaction_date <= endDate;

    return (
      matchesSearch &&
      matchesType &&
      matchesCategory &&
      matchesWallet &&
      matchesStartDate &&
      matchesEndDate
    );
  });

  // Ringkasan berdasarkan hasil filter
  const filteredIncome = filteredTransactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const filteredExpense = filteredTransactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const filteredTransfer = filteredTransactions
    .filter((item) => item.type === "transfer")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  function resetFilters() {
    setSearch("");
    setFilterType("all");
    setFilterCategory("");
    setFilterWallet("");
    setStartDate("");
    setEndDate("");
  }

  const hasActiveFilter =
    search ||
    filterType !== "all" ||
    filterCategory ||
    filterWallet ||
    startDate ||
    endDate;

  return (
    <main className="min-h-screen bg-[#f6f7fb] p-4 text-slate-800 md:p-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8">
          <p className="text-sm text-slate-500">MoneyFlow / Keuangan</p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">
            Transaksi
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Catat pemasukan, pengeluaran, dan transfer antar dompet.
          </p>
        </header>

        {/* Ringkasan keseluruhan */}
        <section className="mb-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-600">
            Ringkasan Seluruh Transaksi
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Total Pemasukan</p>
              <h2 className="mt-3 text-2xl font-bold text-green-600">
                {formatRupiah(totalIncome)}
              </h2>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Total Pengeluaran</p>
              <h2 className="mt-3 text-2xl font-bold text-red-500">
                {formatRupiah(totalExpense)}
              </h2>
            </div>
          </div>
        </section>

        {/* Form tambah dan edit */}
        <section className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <h2 className="mb-5 text-lg font-bold text-slate-900">
            {editingId ? "Edit Transaksi" : "Tambah Transaksi"}
          </h2>

          {editingId && (
            <div className="mb-5 rounded-xl bg-blue-50 p-3 text-sm text-blue-700">
              Kamu sedang mengubah transaksi. Periksa kembali data sebelum
              menyimpan perubahan.
            </div>
          )}

          <form onSubmit={saveTransaction} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Jenis Transaksi
              </label>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setType("Pemasukan");
                    setCategory("");
                  }}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    type === "Pemasukan"
                      ? "border-green-600 bg-green-50 text-green-700"
                      : "border-slate-200 text-slate-500"
                  }`}
                >
                  + Pemasukan
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setType("Pengeluaran");
                    setCategory("");
                  }}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    type === "Pengeluaran"
                      ? "border-red-500 bg-red-50 text-red-600"
                      : "border-slate-200 text-slate-500"
                  }`}
                >
                  − Pengeluaran
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setType("Transfer");
                    setCategory("");
                  }}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    type === "Transfer"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-slate-200 text-slate-500"
                  }`}
                >
                  ⇄ Transfer
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-medium">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Nominal (Rp)
                </label>
                <input
                  type="number"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Contoh: 50000"
                  required
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  Nama Transaksi
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Makan siang"
                  required
                  className="w-full rounded-xl border border-slate-200 p-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium">
                  {type === "Transfer" ? "Dompet Asal" : "Kategori"}
                </label>

                {type === "Transfer" ? (
                  <select
                    value={walletId}
                    onChange={(e) => {
                      const newSource = e.target.value;
                      setWalletId(newSource);

                      if (newSource === toWalletId) {
                        setToWalletId(
                          wallets.find((wallet) => wallet.id !== newSource)
                            ?.id || ""
                        );
                      }
                    }}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
                  >
                    {wallets.map((wallet) => (
                      <option key={wallet.id} value={wallet.id}>
                        {wallet.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
                  >
                    <option value="">Pilih kategori</option>
                    {(type === "Pemasukan"
                      ? ["Gaji", "Bonus", "Bisnis", "Pendapatan Lain"]
                      : [
                          "Makanan",
                          "Transportasi",
                          "Kebutuhan",
                          "Tagihan",
                          "Hiburan",
                          "Investasi",
                          "Lainnya",
                        ]
                    ).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {type === "Transfer" && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Dompet Tujuan
                  </label>
                  <select
                    value={toWalletId}
                    onChange={(e) => setToWalletId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
                  >
                    <option value="">Pilih dompet tujuan</option>
                    {wallets
                      .filter((wallet) => wallet.id !== walletId)
                      .map((wallet) => (
                        <option key={wallet.id} value={wallet.id}>
                          {wallet.name}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {type !== "Transfer" && (
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Sumber Rekening / Dompet
                  </label>
                  <select
                    value={walletId}
                    onChange={(e) => setWalletId(e.target.value)}
                    required
                    disabled={wallets.length === 0}
                    className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
                  >
                    {wallets.length === 0 ? (
                      <option value="">Tambahkan dompet terlebih dahulu</option>
                    ) : (
                      wallets.map((wallet) => (
                        <option key={wallet.id} value={wallet.id}>
                          {wallet.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}
            </div>

            {type === "Transfer" && wallets.length < 2 && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-700">
                Transfer membutuhkan minimal dua dompet. Tambahkan dompet
                kedua terlebih dahulu.
              </p>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={
                  saving ||
                  wallets.length === 0 ||
                  (type === "Transfer" &&
                    (wallets.length < 2 || !toWalletId))
                }
                className="w-full rounded-xl bg-blue-600 p-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50 sm:w-auto sm:px-8"
              >
                {saving
                  ? "Menyimpan..."
                  : editingId
                    ? "Simpan Perubahan"
                    : type === "Transfer"
                      ? "⇄ Simpan Transfer"
                      : "+ Simpan Transaksi"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={saving}
                  className="w-full rounded-xl border border-slate-300 p-3 font-semibold text-slate-600 hover:bg-slate-50 sm:w-auto sm:px-8"
                >
                  Batal Edit
                </button>
              )}
            </div>
          </form>
        </section>

        {/* Filter transaksi */}
        <section className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Cari & Filter Transaksi
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Temukan transaksi berdasarkan kata kunci, kategori, dompet,
                atau tanggal.
              </p>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Reset Filter
            </button>
          </div>

          <div className="mb-4">
            <label className="mb-2 block text-sm font-medium">
              Pencarian
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama transaksi, kategori, atau dompet..."
              className="w-full rounded-xl border border-slate-200 p-3 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Jenis Transaksi
              </label>
              <select
                value={filterType}
                onChange={(e) =>
                  setFilterType(e.target.value as FilterType)
                }
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
              >
                <option value="all">Semua Jenis</option>
                <option value="income">Pemasukan</option>
                <option value="expense">Pengeluaran</option>
                <option value="transfer">Transfer</option>
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Kategori
              </label>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
              >
                <option value="">Semua Kategori</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Dompet
              </label>
              <select
                value={filterWallet}
                onChange={(e) => setFilterWallet(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm"
              >
                <option value="">Semua Dompet</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Dari Tanggal
              </label>
              <input
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Sampai Tanggal
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm"
              />
            </div>
          </div>
        </section>

        {/* Ringkasan hasil filter */}
        <section className="mb-6">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-600">
              Ringkasan Hasil Filter
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {filteredTransactions.length} dari {transactions.length} transaksi
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-green-100 bg-green-50 p-4">
              <p className="text-sm text-green-700">Pemasukan Terfilter</p>
              <p className="mt-2 text-xl font-bold text-green-700">
                {formatRupiah(filteredIncome)}
              </p>
            </div>

            <div className="rounded-2xl border border-red-100 bg-red-50 p-4">
              <p className="text-sm text-red-700">Pengeluaran Terfilter</p>
              <p className="mt-2 text-xl font-bold text-red-600">
                {formatRupiah(filteredExpense)}
              </p>
            </div>

            <div className="rounded-2xl border border-blue-100 bg-blue-50 p-4">
              <p className="text-sm text-blue-700">Transfer Terfilter</p>
              <p className="mt-2 text-xl font-bold text-blue-700">
                {formatRupiah(filteredTransfer)}
              </p>
            </div>
          </div>
        </section>

        {/* Daftar transaksi */}
        <section className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              Daftar Transaksi
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Menampilkan {filteredTransactions.length} transaksi
              {hasActiveFilter ? " sesuai filter" : ""}
            </p>
          </div>

          {loading ? (
            <p className="py-12 text-center text-slate-500">
              Memuat data...
            </p>
          ) : filteredTransactions.length === 0 ? (
            <div className="py-12 text-center">
              <div className="mb-3 text-4xl">🔎</div>
              <p className="font-medium text-slate-700">
                Tidak ada transaksi ditemukan
              </p>
              <p className="mt-1 text-sm text-slate-400">
                Coba ubah kata kunci atau reset filter.
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {filteredTransactions.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 last:border-0"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {item.description}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                      {item.category} · {item.transaction_date}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {item.type === "transfer" ? (
                        <>
                          {getWalletName(item.wallet_id)} →{" "}
                          {getWalletName(item.to_wallet_id)}
                        </>
                      ) : (
                        getWalletName(item.wallet_id)
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`font-bold ${
                        item.type === "income"
                          ? "text-green-600"
                          : item.type === "expense"
                            ? "text-red-500"
                            : "text-blue-600"
                      }`}
                    >
                      {item.type === "income"
                        ? "+"
                        : item.type === "expense"
                          ? "-"
                          : "⇄ "}
                      {formatRupiah(Number(item.amount))}
                    </p>

                    <button
                      type="button"
                      onClick={() => editTransaction(item)}
                      disabled={Boolean(editingId) || Boolean(deletingId)}
                      className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 disabled:opacity-50"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteTransaction(item)}
                      disabled={deletingId === item.id || Boolean(editingId)}
                      className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {deletingId === item.id ? "Menghapus..." : "Hapus"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
