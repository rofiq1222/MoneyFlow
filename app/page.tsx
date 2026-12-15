
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

type Transaction = {
  id: string;
  description: string;
  category: string;
  transaction_date: string;
  amount: number;
  type: "income" | "expense" | "transfer";
  wallet_id: string;
  to_wallet_id: string | null;
};

type Investment = {
  id: string;
  name: string;
  investment_type: string;
  invested_amount: number;
  current_value: number;
};

type MoneyOutRecord = {
  id: string;
  amount: number;
  returned_amount: number;
  type: "pinjaman" | "reimburse";
  status: string;
};

type ChartWeek = {
  label: string;
  income: number;
  expense: number;
};

const menuItems = [
  { icon: "▦", label: "Dashboard", href: "/" },
  { icon: "⇄", label: "Transaksi", href: "/transaksi" },
  { icon: "▤", label: "Dompet & Rekening", href: "/dompet" },
  { icon: "◷", label: "Anggaran", href: "/budget" },
  { icon: "◎", label: "Tujuan Keuangan", href: "/goals" },
  { icon: "↗", label: "Investasi", href: "/investments" },
  { icon: "↔", label: "Uang di Luar", href: "/money-out" },
  { icon: "▥", label: "Laporan", href: "/reports" },
];

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const formatDate = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function getPayCycle() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();

  const start =
    day >= 25
      ? new Date(year, month, 25)
      : new Date(year, month - 1, 25);

  const end = new Date(start.getFullYear(), start.getMonth() + 1, 24);

  const toISO = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  return {
    start: toISO(start),
    end: toISO(end),
    label: `${start.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
    })} – ${end.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })}`,
  };
}

export default function Home() {
  const router = useRouter();

  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);
  const [moneyOutRecords, setMoneyOutRecords] = useState<MoneyOutRecord[]>([]);

  const [loading, setLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [periodLabel, setPeriodLabel] = useState("");
  const [cycleStart, setCycleStart] = useState("");

  // LOGOUT
  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    const supabase = createClient();
    const { error } = await supabase.auth.signOut();

    if (error) {
      alert("Gagal logout: " + error.message);
      setLoggingOut(false);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  // MEMUAT DASHBOARD DAN MEMERIKSA LOGIN
  useEffect(() => {
    let isActive = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      const supabase = createClient();
      const cycle = getPayCycle();

      setPeriodLabel(cycle.label);
      setCycleStart(cycle.start);

      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (!isActive) return;

      // JIKA BELUM LOGIN, ARAHKAN KE HALAMAN LOGIN
      if (authError || !authData.user) {
        router.replace("/login");
        return;
      }

      // SIMPAN EMAIL PENGGUNA
      setUserEmail(authData.user.email || "Akun MoneyFlow");

      const [
        walletResult,
        transactionResult,
        investmentResult,
        moneyOutResult,
      ] = await Promise.all([
        supabase
          .from("wallets")
          .select("id, name, balance")
          .order("created_at", { ascending: true }),

        supabase
          .from("transactions")
          .select(
            "id, description, category, transaction_date, amount, type, wallet_id, to_wallet_id"
          )
          .gte("transaction_date", cycle.start)
          .lte("transaction_date", cycle.end)
          .order("transaction_date", { ascending: false }),

        supabase
          .from("investments")
          .select(
            "id, name, investment_type, invested_amount, current_value"
          )
          .order("created_at", { ascending: false }),

        supabase
          .from("money_out_records")
          .select("id, amount, returned_amount, type, status")
          .eq("user_id", authData.user.id)
          .order("record_date", { ascending: false }),
      ]);

      if (!isActive) return;

      if (walletResult.error) {
        setError("Gagal mengambil data dompet: " + walletResult.error.message);
        setLoading(false);
        return;
      }

      if (transactionResult.error) {
        setError(
          "Gagal mengambil data transaksi: " +
            transactionResult.error.message
        );
        setLoading(false);
        return;
      }

      if (investmentResult.error) {
        setError(
          "Gagal mengambil data investasi: " +
            investmentResult.error.message
        );
        setLoading(false);
        return;
      }

      if (moneyOutResult.error) {
        setError(
          "Gagal mengambil data uang di luar: " +
            moneyOutResult.error.message
        );
        setLoading(false);
        return;
      }

      setWallets((walletResult.data || []) as Wallet[]);
      setTransactions((transactionResult.data || []) as Transaction[]);
      setInvestments((investmentResult.data || []) as Investment[]);
      setMoneyOutRecords((moneyOutResult.data || []) as MoneyOutRecord[]);

      setLoading(false);
    }

    loadDashboard();

    return () => {
      isActive = false;
    };
  }, [router]);

  const totalBalance = wallets.reduce(
    (sum, wallet) => sum + Number(wallet.balance),
    0
  );

  const totalIncome = transactions
    .filter((item) => item.type === "income")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const totalExpense = transactions
    .filter((item) => item.type === "expense")
    .reduce((sum, item) => sum + Number(item.amount), 0);

  const netCashflow = totalIncome - totalExpense;

  // PERHITUNGAN UANG DI LUAR
  const totalMoneyOut = moneyOutRecords.reduce(
    (sum, item) => sum + Number(item.amount),
    0
  );

  const totalMoneyOutReturned = moneyOutRecords.reduce(
    (sum, item) => sum + Number(item.returned_amount),
    0
  );

  const getRemainingAmount = (item: MoneyOutRecord) =>
    Math.max(
      0,
      Number(item.amount) - Number(item.returned_amount)
    );

  const totalMoneyOutRemaining = moneyOutRecords.reduce(
    (sum, item) => sum + getRemainingAmount(item),
    0
  );

  const totalLoanRemaining = moneyOutRecords
    .filter((item) => item.type === "pinjaman")
    .reduce((sum, item) => sum + getRemainingAmount(item), 0);

  const totalReimburseRemaining = moneyOutRecords
    .filter((item) => item.type === "reimburse")
    .reduce((sum, item) => sum + getRemainingAmount(item), 0);

  // PERHITUNGAN INVESTASI
  const totalInvestmentModal = investments.reduce(
    (sum, item) => sum + Number(item.invested_amount),
    0
  );

  const totalInvestmentValue = investments.reduce(
    (sum, item) => sum + Number(item.current_value),
    0
  );

  const totalInvestmentProfit =
    totalInvestmentValue - totalInvestmentModal;

  const totalInvestmentReturn =
    totalInvestmentModal > 0
      ? (totalInvestmentProfit / totalInvestmentModal) * 100
      : 0;

  // DATA GRAFIK
  const chartWeeks: ChartWeek[] = Array.from(
    { length: 5 },
    (_, index) => ({
      label: `Minggu ${index + 1}`,
      income: 0,
      expense: 0,
    })
  );

  if (cycleStart) {
    const startDate = new Date(cycleStart + "T00:00:00");

    transactions.forEach((item) => {
      const itemDate = new Date(item.transaction_date + "T00:00:00");

      const dayDifference = Math.floor(
        (itemDate.getTime() - startDate.getTime()) / 86400000
      );

      const weekIndex = Math.min(
        4,
        Math.max(0, Math.floor(dayDifference / 7))
      );

      if (item.type === "income") {
        chartWeeks[weekIndex].income += Number(item.amount);
      }

      if (item.type === "expense") {
        chartWeeks[weekIndex].expense += Number(item.amount);
      }
    });
  }

  const chartMaximum = Math.max(
    1,
    ...chartWeeks.flatMap((week) => [week.income, week.expense])
  );

  function getWalletName(id: string) {
    return wallets.find((wallet) => wallet.id === id)?.name || "Dompet";
  }

  // TAMPILAN SAAT MEMERIKSA LOGIN
  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#f6f7fb]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
          <p className="text-sm text-slate-500">
            Memeriksa sesi dan memuat MoneyFlow...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f7fb] text-slate-800 md:flex">
      {/* SIDEBAR DESKTOP */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-6 md:flex md:flex-col">
        <div className="mb-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-xl font-bold text-white">
            M
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight">MoneyFlow</h1>
            <p className="text-xs text-slate-400">
              Personal Finance Tracker
            </p>
          </div>
        </div>

        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Menu Utama
        </p>

        <nav className="space-y-2">
          {menuItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition ${
                item.href === "/"
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-500 hover:bg-slate-50 hover:text-blue-600"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="mt-auto rounded-2xl bg-blue-50 p-4">
          <p className="text-sm font-semibold text-blue-900">
            Kelola keuanganmu
          </p>
          <p className="mt-1 text-xs leading-5 text-blue-700">
            Pantau pemasukan dan pengeluaran dalam satu tempat.
          </p>
        </div>
      </aside>

      {/* KONTEN DASHBOARD */}
      <section className="min-w-0 flex-1 p-4 pb-24 md:p-8">
        <header className="mb-8 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              Selamat datang kembali 👋
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Dashboard
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ringkasan keuangan pribadi kamu
            </p>
          </div>

          {/* EMAIL PENGGUNA DAN LOGOUT */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-slate-400">
                Login sebagai
              </p>
              <p className="max-w-[200px] truncate text-sm font-semibold text-slate-700">
                {userEmail}
              </p>
            </div>

            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-100 font-bold text-blue-700">
              {userEmail.charAt(0).toUpperCase() || "M"}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loggingOut ? "Keluar..." : "Logout"}
            </button>
          </div>
        </header>

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* SALDO, PEMASUKAN, PENGELUARAN */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl bg-blue-600 p-6 text-white shadow-sm sm:col-span-2 xl:col-span-1">
            <p className="text-sm text-blue-100">
              Total Saldo Seluruh Dompet
            </p>
            <h3 className="mt-3 text-3xl font-bold">
              {formatRupiah(totalBalance)}
            </h3>
            <p className="mt-4 text-xs text-blue-100">
              {wallets.length} dompet terdaftar
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Pemasukan</p>
              <span className="rounded-xl bg-green-50 p-2 text-green-600">
                ↙
              </span>
            </div>
            <h3 className="mt-4 text-2xl font-bold text-green-600">
              {formatRupiah(totalIncome)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Periode {periodLabel || "..."}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Total Pengeluaran</p>
              <span className="rounded-xl bg-red-50 p-2 text-red-500">
                ↗
              </span>
            </div>
            <h3 className="mt-4 text-2xl font-bold text-red-500">
              {formatRupiah(totalExpense)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Periode {periodLabel || "..."}
            </p>
          </div>
        </div>

        {/* RINGKASAN UANG DI LUAR */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Ringkasan Uang di Luar
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Pinjaman dan reimburse yang belum kembali
              </p>
            </div>

            <Link
              href="/money-out"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Kelola Uang di Luar →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Total Uang Dicatat</p>
              <p className="mt-2 text-xl font-bold text-slate-900">
                {formatRupiah(totalMoneyOut)}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-blue-600">Belum Kembali</p>
              <p className="mt-2 text-xl font-bold text-blue-700">
                {formatRupiah(totalMoneyOutRemaining)}
              </p>
            </div>

            <div className="rounded-xl bg-orange-50 p-4">
              <p className="text-xs text-orange-600">Sisa Pinjaman</p>
              <p className="mt-2 text-xl font-bold text-orange-700">
                {formatRupiah(totalLoanRemaining)}
              </p>
            </div>

            <div className="rounded-xl bg-purple-50 p-4">
              <p className="text-xs text-purple-600">Sisa Reimburse</p>
              <p className="mt-2 text-xl font-bold text-purple-700">
                {formatRupiah(totalReimburseRemaining)}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-xs text-green-600">Sudah Dikembalikan</p>
              <p className="mt-2 text-xl font-bold text-green-700">
                {formatRupiah(totalMoneyOutReturned)}
              </p>
            </div>
          </div>

          {moneyOutRecords.length === 0 && (
            <p className="mt-4 text-center text-xs text-slate-400">
              Belum ada catatan uang di luar.
            </p>
          )}
        </div>

        {/* RINGKASAN INVESTASI */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Ringkasan Investasi
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Nilai seluruh portofolio investasi kamu
              </p>
            </div>
            <Link
              href="/investments"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Kelola Investasi →
            </Link>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Total Modal</p>
              <p className="mt-2 text-xl font-bold text-slate-900">
                {formatRupiah(totalInvestmentModal)}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-blue-600">
                Nilai Portofolio Saat Ini
              </p>
              <p className="mt-2 text-xl font-bold text-blue-700">
                {formatRupiah(totalInvestmentValue)}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Keuntungan / Kerugian
              </p>
              <p
                className={`mt-2 text-xl font-bold ${
                  totalInvestmentProfit >= 0
                    ? "text-green-600"
                    : "text-red-600"
                }`}
              >
                {totalInvestmentProfit > 0 ? "+" : ""}
                {formatRupiah(totalInvestmentProfit)}
              </p>
              <p
                className={`mt-1 text-xs font-semibold ${
                  totalInvestmentReturn >= 0
                    ? "text-green-600"
                    : "text-red-600"
                }`}
              >
                {totalInvestmentReturn > 0 ? "+" : ""}
                {totalInvestmentReturn.toFixed(2)}% return
              </p>
            </div>
          </div>

          {investments.length === 0 ? (
            <p className="mt-4 text-center text-xs text-slate-400">
              Belum ada investasi. Tambahkan investasi pertamamu.
            </p>
          ) : (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="mb-3 text-xs font-semibold text-slate-500">
                Daftar Investasi
              </p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {investments.map((item) => {
                  const profit =
                    Number(item.current_value) -
                    Number(item.invested_amount);

                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-100 p-4"
                    >
                      <p className="text-sm font-semibold text-slate-800">
                        {item.name || item.investment_type}
                      </p>
                      <p className="mt-2 text-xs text-slate-400">
                        Nilai saat ini
                      </p>
                      <p className="mt-1 font-bold text-slate-900">
                        {formatRupiah(Number(item.current_value))}
                      </p>
                      <p
                        className={`mt-2 text-xs font-semibold ${
                          profit >= 0
                            ? "text-green-600"
                            : "text-red-600"
                        }`}
                      >
                        {profit > 0 ? "+" : ""}
                        {formatRupiah(profit)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* ARUS KAS */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Arus Kas Bersih
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Pemasukan dikurangi pengeluaran
              </p>
            </div>
            <span
              className={`rounded-lg px-3 py-2 text-xs font-semibold ${
                netCashflow >= 0
                  ? "bg-green-50 text-green-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {netCashflow >= 0 ? "Surplus" : "Defisit"}
            </span>
          </div>

          <p
            className={`mt-4 text-3xl font-bold ${
              netCashflow >= 0 ? "text-green-600" : "text-red-500"
            }`}
          >
            {formatRupiah(netCashflow)}
          </p>
          <p className="mt-2 text-xs text-slate-400">
            Periode {periodLabel || "..."}
          </p>
        </div>

        {/* GRAFIK DAN AKSI CEPAT */}
        <div className="mb-6 grid gap-6 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm xl:col-span-2">
            <div className="mb-6">
              <h3 className="font-bold text-slate-900">
                Grafik Pemasukan & Pengeluaran
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Perbandingan mingguan · {periodLabel || "..."}
              </p>
            </div>

            <div className="mb-5 flex flex-wrap gap-5 text-xs">
              <span className="flex items-center gap-2 text-slate-500">
                <span className="h-3 w-3 rounded-sm bg-green-500" />
                Pemasukan
              </span>
              <span className="flex items-center gap-2 text-slate-500">
                <span className="h-3 w-3 rounded-sm bg-red-400" />
                Pengeluaran
              </span>
            </div>

            <div className="flex h-52 items-end justify-around gap-3 border-b border-slate-100 pb-2">
              {chartWeeks.map((week) => (
                <div
                  key={week.label}
                  className="flex h-full flex-1 flex-col items-center justify-end"
                >
                  <div className="flex h-full w-full items-end justify-center gap-1">
                    <div
                      title={`Pemasukan: ${formatRupiah(week.income)}`}
                      className="w-5 max-w-[40%] rounded-t-md bg-green-500 transition-all"
                      style={{
                        height: `${
                          week.income === 0
                            ? 0
                            : Math.max(
                                3,
                                (week.income / chartMaximum) * 100
                              )
                        }%`,
                      }}
                    />
                    <div
                      title={`Pengeluaran: ${formatRupiah(week.expense)}`}
                      className="w-5 max-w-[40%] rounded-t-md bg-red-400 transition-all"
                      style={{
                        height: `${
                          week.expense === 0
                            ? 0
                            : Math.max(
                                3,
                                (week.expense / chartMaximum) * 100
                              )
                        }%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 text-center text-[10px] text-slate-400 sm:text-xs">
                    {week.label}
                  </p>
                </div>
              ))}
            </div>

            {transactions.length === 0 && (
              <p className="mt-4 text-center text-xs text-slate-400">
                Belum ada transaksi pada periode ini.
              </p>
            )}
          </div>

          {/* AKSI CEPAT */}
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <h3 className="font-bold text-slate-900">Aksi Cepat</h3>
            <p className="mt-1 text-xs text-slate-400">
              Kelola keuangan dengan mudah
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <Link
                href="/transaksi"
                className="rounded-xl bg-blue-50 p-4 text-center text-sm font-medium text-blue-700 hover:bg-blue-100"
              >
                <span className="mb-2 block text-xl">＋</span>
                Pemasukan
              </Link>

              <Link
                href="/transaksi"
                className="rounded-xl bg-red-50 p-4 text-center text-sm font-medium text-red-600 hover:bg-red-100"
              >
                <span className="mb-2 block text-xl">－</span>
                Pengeluaran
              </Link>

              <Link
                href="/transaksi"
                className="rounded-xl bg-purple-50 p-4 text-center text-sm font-medium text-purple-700 hover:bg-purple-100"
              >
                <span className="mb-2 block text-xl">⇄</span>
                Transfer
              </Link>

              <Link
                href="/dompet"
                className="rounded-xl bg-green-50 p-4 text-center text-sm font-medium text-green-700 hover:bg-green-100"
              >
                <span className="mb-2 block text-xl">◎</span>
                Dompet
              </Link>
            </div>
          </div>
        </div>

        {/* DAFTAR DOMPET */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900">
                Dompet & Rekening
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Saldo setiap rekening
              </p>
            </div>
            <Link
              href="/dompet"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Kelola →
            </Link>
          </div>

          {wallets.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Belum ada dompet. Tambahkan dompet terlebih dahulu.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {wallets.map((wallet) => (
                <div
                  key={wallet.id}
                  className="rounded-xl border border-slate-100 p-4"
                >
                  <p className="text-sm text-slate-500">{wallet.name}</p>
                  <p className="mt-2 text-lg font-bold text-slate-900">
                    {formatRupiah(Number(wallet.balance))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* TRANSAKSI TERBARU */}
        <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-slate-900">
                Transaksi Terbaru
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Aktivitas keuangan periode berjalan
              </p>
            </div>

            <Link
              href="/transaksi"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Lihat semua →
            </Link>
          </div>

          {transactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Belum ada transaksi pada periode ini.
            </p>
          ) : (
            <div className="space-y-4">
              {transactions.slice(0, 5).map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-xl">
                      {transaction.type === "income"
                        ? "💰"
                        : transaction.type === "expense"
                          ? "💸"
                          : "⇄"}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {transaction.description}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {transaction.category} ·{" "}
                        {formatDate(transaction.transaction_date)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {transaction.type === "transfer"
                          ? `${getWalletName(transaction.wallet_id)} → ${
                              transaction.to_wallet_id
                                ? getWalletName(transaction.to_wallet_id)
                                : "Dompet"
                            }`
                          : getWalletName(transaction.wallet_id)}
                      </p>
                    </div>
                  </div>

                  <p
                    className={`text-sm font-bold ${
                      transaction.type === "income"
                        ? "text-green-600"
                        : transaction.type === "expense"
                          ? "text-red-500"
                          : "text-blue-600"
                    }`}
                  >
                    {transaction.type === "income"
                      ? "+"
                      : transaction.type === "expense"
                        ? "-"
                        : "⇄ "}
                    {formatRupiah(Number(transaction.amount))}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <footer className="py-6 text-center text-xs text-slate-400">
          MoneyFlow · Personal Finance Tracker
        </footer>
      </section>

      {/* NAVIGASI MOBILE */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-slate-200 bg-white px-2 py-2 md:hidden">
        <div className="flex items-center justify-around gap-1">
          {menuItems.map((item) => (
            <Link
              key={item.label}
              href={item.href}
              title={item.label}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg py-2 text-[10px] font-medium ${
                item.href === "/"
                  ? "text-blue-600"
                  : "text-slate-500 hover:bg-slate-50"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span className="w-full truncate text-center">
                {item.label}
              </span>
            </Link>
          ))}
        </div>
      </nav>
    </main>
  );
}
