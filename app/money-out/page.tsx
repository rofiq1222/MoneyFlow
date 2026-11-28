
"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { createClient } from "@/utils/supabase/client";

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

type MoneyOutRecord = {
  id: string;
  wallet_id: string;
  type: "pinjaman" | "reimburse";
  person_name: string;
  description: string | null;
  amount: number;
  returned_amount: number;
  record_date: string;
  status: string;
};

type Repayment = {
  id: string;
  money_out_id: string;
  wallet_id: string;
  amount: number;
  repayment_date: string;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

export default function MoneyOutPage() {
  const supabase = createClient();

  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [records, setRecords] = useState<MoneyOutRecord[]>([]);
  const [repayments, setRepayments] = useState<Repayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [type, setType] = useState<"pinjaman" | "reimburse">("pinjaman");
  const [walletId, setWalletId] = useState("");
  const [personName, setPersonName] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [recordDate, setRecordDate] = useState("");

  const [selectedRecord, setSelectedRecord] = useState("");
  const [repaymentWallet, setRepaymentWallet] = useState("");
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [repaymentDate, setRepaymentDate] = useState("");

  useEffect(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    const todayString = `${year}-${month}-${day}`;

    setRecordDate(todayString);
    setRepaymentDate(todayString);

    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadData() {
    setLoading(true);
    setErrorMessage("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setErrorMessage("Silakan login terlebih dahulu.");
      setLoading(false);
      return;
    }

    const [walletResult, recordResult, repaymentResult] =
      await Promise.all([
        supabase
          .from("wallets")
          .select("id, name, balance")
          .eq("user_id", user.id)
          .order("created_at", { ascending: true }),

        supabase
          .from("money_out_records")
          .select("*")
          .eq("user_id", user.id)
          .order("record_date", { ascending: false }),

        supabase
          .from("money_out_repayments")
          .select("*")
          .eq("user_id", user.id)
          .order("repayment_date", { ascending: false }),
      ]);

    if (walletResult.error) {
      setErrorMessage(walletResult.error.message);
    } else {
      const walletData = (walletResult.data || []) as Wallet[];
      setWallets(walletData);

      if (walletData.length > 0) {
        setWalletId((current) => current || walletData[0].id);
        setRepaymentWallet((current) => current || walletData[0].id);
      }
    }

    if (recordResult.error) {
      setErrorMessage(recordResult.error.message);
    } else {
      setRecords((recordResult.data || []) as MoneyOutRecord[]);
    }

    if (repaymentResult.error) {
      setErrorMessage(repaymentResult.error.message);
    } else {
      setRepayments((repaymentResult.data || []) as Repayment[]);
    }

    setLoading(false);
  }

  const totalAmount = records.reduce(
    (total, item) => total + Number(item.amount),
    0
  );

  const totalReturned = records.reduce(
    (total, item) => total + Number(item.returned_amount),
    0
  );

  const totalRemaining = totalAmount - totalReturned;

  const unpaidRecords = records.filter(
    (item) => Number(item.amount) > Number(item.returned_amount)
  );

  async function handleCreateRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    const numericAmount = Number(amount);

    if (!walletId || !personName.trim() || numericAmount <= 0 || !recordDate) {
      setErrorMessage("Lengkapi semua data dengan benar.");
      return;
    }

    const selectedWallet = wallets.find((item) => item.id === walletId);

    if (!selectedWallet) {
      setErrorMessage("Dompet tidak ditemukan.");
      return;
    }

    if (Number(selectedWallet.balance) < numericAmount) {
      setErrorMessage("Saldo dompet tidak mencukupi.");
      return;
    }

    setSaving(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setErrorMessage("Silakan login terlebih dahulu.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("money_out_records").insert({
      user_id: user.id,
      wallet_id: walletId,
      type,
      person_name: personName.trim(),
      description: description.trim() || null,
      amount: numericAmount,
      returned_amount: 0,
      record_date: recordDate,
      status: "Belum Lunas",
    });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setMessage("Catatan berhasil disimpan dan saldo dompet telah dikurangi.");
    setPersonName("");
    setDescription("");
    setAmount("");

    await loadData();
    setSaving(false);
  }

  async function handleRepayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");

    const numericAmount = Number(repaymentAmount);
    const record = records.find((item) => item.id === selectedRecord);

    if (!record) {
      setErrorMessage("Pilih catatan yang akan dikembalikan.");
      return;
    }

    const remaining =
      Number(record.amount) - Number(record.returned_amount);

    if (!repaymentWallet || numericAmount <= 0 || !repaymentDate) {
      setErrorMessage("Pilih dompet, tanggal, dan masukkan jumlah pengembalian.");
      return;
    }

    if (numericAmount > remaining) {
      setErrorMessage("Jumlah pengembalian melebihi sisa tagihan.");
      return;
    }

    setSaving(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setErrorMessage("Silakan login terlebih dahulu.");
      setSaving(false);
      return;
    }

    const { error } = await supabase
      .from("money_out_repayments")
      .insert({
        user_id: user.id,
        money_out_id: selectedRecord,
        wallet_id: repaymentWallet,
        amount: numericAmount,
        repayment_date: repaymentDate,
      });

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setMessage(
      "Pengembalian berhasil dicatat dan saldo dompet telah bertambah."
    );

    setRepaymentAmount("");
    setSelectedRecord("");

    await loadData();
    setSaving(false);
  }

  function getWalletName(id: string) {
    return wallets.find((wallet) => wallet.id === id)?.name || "-";
  }

  function getStatusStyle(status: string) {
    if (status === "Lunas") {
      return "bg-green-100 text-green-700";
    }

    if (status === "Sebagian") {
      return "bg-yellow-100 text-yellow-700";
    }

    return "bg-red-100 text-red-700";
  }

  const selectedRecordData = records.find(
    (item) => item.id === selectedRecord
  );

  const selectedRemaining = selectedRecordData
    ? Number(selectedRecordData.amount) -
      Number(selectedRecordData.returned_amount)
    : 0;

  const cardStyle =
    "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm";

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Uang di Luar</h1>
          <p className="mt-1 text-sm text-gray-500">
            Pantau uang yang dipinjamkan dan pengeluaran yang harus
            dikembalikan.
          </p>
        </div>

        {message && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className={cardStyle}>
            <p className="text-sm text-gray-500">Total Uang di Luar</p>
            <p className="mt-2 text-xl font-bold">
              {formatRupiah(totalAmount)}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-gray-500">Sudah Dikembalikan</p>
            <p className="mt-2 text-xl font-bold text-green-600">
              {formatRupiah(totalReturned)}
            </p>
          </div>

          <div className={cardStyle}>
            <p className="text-sm text-gray-500">Belum Dikembalikan</p>
            <p className="mt-2 text-xl font-bold text-red-600">
              {formatRupiah(totalRemaining)}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateRecord} className={cardStyle}>
            <h2 className="mb-4 text-lg font-bold">Catat Uang Keluar</h2>

            <div className="mb-4">
              <label className="mb-2 block text-sm font-medium">
                Jenis Pencatatan
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType("pinjaman")}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    type === "pinjaman"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-gray-200"
                  }`}
                >
                  Pinjaman
                </button>

                <button
                  type="button"
                  onClick={() => setType("reimburse")}
                  className={`rounded-xl border p-3 text-sm font-semibold ${
                    type === "reimburse"
                      ? "border-blue-600 bg-blue-50 text-blue-700"
                      : "border-gray-200"
                  }`}
                >
                  Reimburse
                </button>
              </div>
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                {type === "pinjaman" ? "Nama Peminjam" : "Pihak yang Mengganti"}
              </label>
              <input
                value={personName}
                onChange={(event) => setPersonName(event.target.value)}
                placeholder={
                  type === "pinjaman"
                    ? "Contoh: Budi"
                    : "Contoh: Kantor / Perusahaan"
                }
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
              />
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Keterangan
              </label>
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Contoh: Pinjaman pribadi / beli kebutuhan kantor"
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
              />
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Nominal
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="Masukkan nominal"
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
              />
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Sumber Dompet
              </label>
              <select
                value={walletId}
                onChange={(event) => setWalletId(event.target.value)}
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              >
                <option value="">Pilih dompet</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name} — {formatRupiah(Number(wallet.balance))}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-5">
              <label className="mb-1 block text-sm font-medium">Tanggal</label>
              <input
                type="date"
                value={recordDate}
                onChange={(event) => setRecordDate(event.target.value)}
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              />
            </div>

            <button
              type="submit"
              disabled={saving || loading || wallets.length === 0 || !recordDate}
              className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Catatan"}
            </button>

            {wallets.length === 0 && !loading && (
              <p className="mt-3 text-sm text-red-600">
                Tambahkan dompet terlebih dahulu di menu Dompet & Rekening.
              </p>
            )}
          </form>

          <form onSubmit={handleRepayment} className={cardStyle}>
            <h2 className="mb-4 text-lg font-bold">
              Catat Pengembalian Uang
            </h2>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Pilih Catatan
              </label>
              <select
                value={selectedRecord}
                onChange={(event) => setSelectedRecord(event.target.value)}
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              >
                <option value="">Pilih pinjaman / reimburse</option>
                {unpaidRecords.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.person_name} — Sisa{" "}
                    {formatRupiah(
                      Number(item.amount) - Number(item.returned_amount)
                    )}
                  </option>
                ))}
              </select>
            </div>

            {selectedRecordData && (
              <div className="mb-4 rounded-xl bg-blue-50 p-3 text-sm">
                <p className="font-semibold">{selectedRecordData.person_name}</p>
                <p className="mt-1 text-gray-600">
                  Total: {formatRupiah(Number(selectedRecordData.amount))}
                </p>
                <p className="text-gray-600">
                  Sudah kembali:{" "}
                  {formatRupiah(Number(selectedRecordData.returned_amount))}
                </p>
                <p className="font-bold text-blue-700">
                  Sisa: {formatRupiah(selectedRemaining)}
                </p>
              </div>
            )}

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Nominal Pengembalian
              </label>
              <input
                type="number"
                min="1"
                max={selectedRemaining || undefined}
                step="1"
                value={repaymentAmount}
                onChange={(event) => setRepaymentAmount(event.target.value)}
                placeholder="Masukkan nominal"
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5 outline-none focus:border-blue-500"
              />
            </div>

            <div className="mb-4">
              <label className="mb-1 block text-sm font-medium">
                Masuk ke Dompet
              </label>
              <select
                value={repaymentWallet}
                onChange={(event) => setRepaymentWallet(event.target.value)}
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              >
                <option value="">Pilih dompet penerima</option>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="mb-5">
              <label className="mb-1 block text-sm font-medium">
                Tanggal Pengembalian
              </label>
              <input
                type="date"
                value={repaymentDate}
                onChange={(event) => setRepaymentDate(event.target.value)}
                required
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              />
            </div>

            <button
              type="submit"
              disabled={saving || unpaidRecords.length === 0 || !repaymentDate}
              className="w-full rounded-xl bg-green-600 px-4 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              {saving ? "Menyimpan..." : "Simpan Pengembalian"}
            </button>

            {unpaidRecords.length === 0 && (
              <p className="mt-3 text-sm text-gray-500">
                Belum ada catatan yang menunggu pengembalian.
              </p>
            )}
          </form>
        </section>

        <section className={cardStyle}>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold">Daftar Uang di Luar</h2>
            <button
              onClick={loadData}
              type="button"
              className="rounded-lg border px-3 py-2 text-sm hover:bg-gray-50"
            >
              ↻ Refresh
            </button>
          </div>

          {loading ? (
            <p className="py-6 text-center text-gray-500">Memuat data...</p>
          ) : records.length === 0 ? (
            <p className="py-6 text-center text-gray-500">
              Belum ada catatan uang di luar.
            </p>
          ) : (
            <div className="space-y-3">
              {records.map((item) => {
                const remaining =
                  Number(item.amount) - Number(item.returned_amount);

                const progress =
                  Number(item.amount) > 0
                    ? (Number(item.returned_amount) / Number(item.amount)) * 100
                    : 0;

                const itemRepayments = repayments.filter(
                  (repayment) => repayment.money_out_id === item.id
                );

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-gray-200 p-4"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row">
                      <div>
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="font-bold">{item.person_name}</span>
                          <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                            {item.type === "pinjaman" ? "Pinjaman" : "Reimburse"}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${getStatusStyle(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        </div>

                        <p className="text-sm text-gray-500">
                          {item.description || "Tidak ada keterangan"}
                        </p>

                        <p className="mt-1 text-xs text-gray-400">
                          {item.record_date} · Dompet: {getWalletName(item.wallet_id)}
                        </p>
                      </div>

                      <div className="sm:text-right">
                        <p className="text-xs text-gray-500">
                          Sisa Belum Kembali
                        </p>
                        <p className="text-lg font-bold text-red-600">
                          {formatRupiah(remaining)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                      <div>
                        <p className="text-xs text-gray-500">Total Awal</p>
                        <p className="font-semibold">
                          {formatRupiah(Number(item.amount))}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500">Sudah Kembali</p>
                        <p className="font-semibold text-green-600">
                          {formatRupiah(Number(item.returned_amount))}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-gray-500">Progres</p>
                        <p className="font-semibold">{progress.toFixed(1)}%</p>
                      </div>
                    </div>

                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-green-500"
                        style={{ width: `${Math.min(progress, 100)}%` }}
                      />
                    </div>

                    {itemRepayments.length > 0 && (
                      <details className="mt-4 rounded-lg bg-gray-50 p-3">
                        <summary className="cursor-pointer text-sm font-semibold">
                          Riwayat Pengembalian ({itemRepayments.length})
                        </summary>

                        <div className="mt-3 space-y-2">
                          {itemRepayments.map((repayment) => (
                            <div
                              key={repayment.id}
                              className="flex flex-wrap justify-between gap-2 border-b border-gray-200 pb-2 text-sm last:border-0"
                            >
                              <span className="text-gray-500">
                                {repayment.repayment_date} ·{" "}
                                {getWalletName(repayment.wallet_id)}
                              </span>
                              <span className="font-semibold text-green-600">
                                +{formatRupiah(Number(repayment.amount))}
                              </span>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
