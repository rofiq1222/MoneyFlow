"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/utils/supabase/client";

type Wallet = {
  id: string;
  name: string;
  balance: number;
};

type Transaction = {
  id: string;
  description: string | null;
  category: string | null;
  transaction_date: string;
  amount: number;
  type: "income" | "expense" | "transfer";
  wallet_id: string | null;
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

type ChartItem = {
  label: string;
  income: number;
  expense: number;
};

type ChartPeriod = "Mingguan" | "Bulanan" | "Periode Gaji";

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
  }).format(Number.isFinite(value) ? value : 0);

const formatDate = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const toISO = (date: Date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

function getPayCycle() {
  const now = new Date();

  const start =
    now.getDate() >= 25
      ? new Date(now.getFullYear(), now.getMonth(), 25)
      : new Date(now.getFullYear(), now.getMonth() - 1, 25);

  const end = new Date(
    start.getFullYear(),
    start.getMonth() + 1,
    24
  );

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

function dateDifference(start: string, end: string) {
  const a = new Date(start + "T00:00:00").getTime();
  const b = new Date(end + "T00:00:00").getTime();

  return Math.max(0, Math.round((b - a) / 86400000));
}

function getWeekStart(date: Date) {
  const result = new Date(date);
  const day = result.getDay();

  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  result.setHours(0, 0, 0, 0);

  return result;
}

function isInvestmentTransaction(item: Transaction) {
  return (item.category || "").trim().toLowerCase() === "investasi";
}

function getChange(current: number, previous: number) {
  if (previous === 0) {
    return current === 0 ? 0 : null;
  }

  return ((current - previous) / Math.abs(previous)) * 100;
}

function Comparison({
  current,
  previous,
  lowerIsBetter = false,
}: {
  current: number;
  previous: number;
  lowerIsBetter?: boolean;
}) {
  const change = getChange(current, previous);

  if (change === null) {
    return (
      <p className="mt-2 text-xs text-slate-400">
        Belum ada data periode sebelumnya
      </p>
    );
  }

  const improved =
    current === previous
      ? true
      : lowerIsBetter
        ? current < previous
        : current > previous;

  return (
    <p
      className={`mt-2 text-xs font-medium ${
        improved ? "text-green-600" : "text-red-500"
      }`}
    >
      {change > 0 ? "↑ " : change < 0 ? "↓ " : ""}
      {Math.abs(change).toFixed(1)}% dibanding periode sebelumnya
    </p>
  );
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
  const [cycleEnd, setCycleEnd] = useState("");
  const [today, setToday] = useState("");
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>("Mingguan");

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

  useEffect(() => {
    let isActive = true;

    async function loadDashboard() {
      setLoading(true);
      setError("");

      try {
        const supabase = createClient();
        const now = new Date();
        const cycle = getPayCycle();
        const currentDate = toISO(now);

        const historyStart = toISO(
          new Date(now.getFullYear(), now.getMonth() - 6, 1)
        );

        setPeriodLabel(cycle.label);
        setCycleStart(cycle.start);
        setCycleEnd(cycle.end);
        setToday(currentDate);

        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (!isActive) return;

        if (authError || !authData.user) {
          router.replace("/login");
          return;
        }

        const userId = authData.user.id;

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
            .eq("user_id", userId)
            .order("created_at", { ascending: true }),

          supabase
            .from("transactions")
            .select(
              "id, description, category, transaction_date, amount, type, wallet_id, to_wallet_id"
            )
            .eq("user_id", userId)
            .gte("transaction_date", historyStart)
            .lte("transaction_date", currentDate)
            .order("transaction_date", { ascending: false }),

          supabase
            .from("investments")
            .select("id, name, investment_type, invested_amount, current_value")
            .eq("user_id", userId)
            .order("created_at", { ascending: false }),

          supabase
            .from("money_out_records")
            .select("id, amount, returned_amount, type, status")
            .eq("user_id", userId)
            .order("record_date", { ascending: false }),
        ]);

        if (!isActive) return;

        if (walletResult.error) {
          throw new Error(
            "Gagal mengambil data dompet: " + walletResult.error.message
          );
        }

        if (transactionResult.error) {
          throw new Error(
            "Gagal mengambil data transaksi: " +
              transactionResult.error.message
          );
        }

        if (investmentResult.error) {
          throw new Error(
            "Gagal mengambil data investasi: " +
              investmentResult.error.message
          );
        }

        if (moneyOutResult.error) {
          throw new Error(
            "Gagal mengambil data uang di luar: " +
              moneyOutResult.error.message
          );
        }

        setWallets((walletResult.data || []) as Wallet[]);
        setTransactions((transactionResult.data || []) as Transaction[]);
        setInvestments((investmentResult.data || []) as Investment[]);
        setMoneyOutRecords((moneyOutResult.data || []) as MoneyOutRecord[]);
      } catch (err) {
        if (!isActive) return;

        setError(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memuat dashboard."
        );
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    loadDashboard();

    return () => {
      isActive = false;
    };
  }, [router]);

  // TOTAL SALDO DAN ASET
  const totalBalance = wallets.reduce(
    (sum, item) => sum + Number(item.balance || 0),
    0
  );

  const totalInvestmentModal = investments.reduce(
    (sum, item) => sum + Number(item.invested_amount || 0),
    0
  );

  const totalInvestmentValue = investments.reduce(
    (sum, item) => sum + Number(item.current_value || 0),
    0
  );

  const totalInvestmentProfit =
    totalInvestmentValue - totalInvestmentModal;

  const totalInvestmentReturn =
    totalInvestmentModal > 0
      ? (totalInvestmentProfit / totalInvestmentModal) * 100
      : 0;

  const getRemainingAmount = (item: MoneyOutRecord) =>
    Math.max(
      0,
      Number(item.amount || 0) - Number(item.returned_amount || 0)
    );

  const totalMoneyOut = moneyOutRecords.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const totalMoneyOutReturned = moneyOutRecords.reduce(
    (sum, item) => sum + Number(item.returned_amount || 0),
    0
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

  const totalAssets =
    totalBalance + totalInvestmentValue + totalMoneyOutRemaining;

  // PERIODE GAJI SAAT INI DAN SEBELUMNYA
  const previousCycleStart = cycleStart
    ? toISO(
        new Date(
          new Date(cycleStart + "T00:00:00").getFullYear(),
          new Date(cycleStart + "T00:00:00").getMonth() - 1,
          25
        )
      )
    : "";

  const previousCycleEnd = cycleStart
    ? toISO(
        new Date(
          new Date(cycleStart + "T00:00:00").getFullYear(),
          new Date(cycleStart + "T00:00:00").getMonth(),
          24
        )
      )
    : "";

  const currentTransactions = useMemo(
    () =>
      transactions.filter(
        (item) =>
          item.transaction_date >= cycleStart &&
          item.transaction_date <= cycleEnd &&
          item.transaction_date <= today
      ),
    [transactions, cycleStart, cycleEnd, today]
  );

  const previousTransactions = useMemo(
    () =>
      transactions.filter(
        (item) =>
          item.transaction_date >= previousCycleStart &&
          item.transaction_date <= previousCycleEnd
      ),
    [transactions, previousCycleStart, previousCycleEnd]
  );

  function calculatePeriod(items: Transaction[]) {
    const income = items
      .filter((item) => item.type === "income")
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const investment = items
      .filter(
        (item) =>
          item.type === "expense" && isInvestmentTransaction(item)
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    const expense = items
      .filter(
        (item) =>
          item.type === "expense" && !isInvestmentTransaction(item)
      )
      .reduce((sum, item) => sum + Number(item.amount || 0), 0);

    return {
      income,
      expense,
      investment,
      net: income - expense - investment,
      saving: income - expense,
    };
  }

  const currentPeriod = calculatePeriod(currentTransactions);
  const previousPeriod = calculatePeriod(previousTransactions);

  const totalIncome = currentPeriod.income;
  const totalExpense = currentPeriod.expense;
  const totalInvestmentAllocation = currentPeriod.investment;
  const netCashflow = currentPeriod.net;

  // KATEGORI PENGELUARAN KONSUMTIF
  const expenseCategories = useMemo(() => {
    const totals = new Map<string, number>();

    currentTransactions
      .filter(
        (item) =>
          item.type === "expense" && !isInvestmentTransaction(item)
      )
      .forEach((item) => {
        const category = item.category?.trim() || "Tanpa Kategori";

        totals.set(
          category,
          (totals.get(category) || 0) + Number(item.amount || 0)
        );
      });

    return Array.from(totals.entries())
      .map(([name, amount]) => ({
        name,
        amount,
        percentage: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [currentTransactions, totalExpense]);

  const topExpenseCategories = expenseCategories.slice(0, 5);

  // RASIO KEUANGAN
  const expenseRatio =
    totalIncome > 0 ? (totalExpense / totalIncome) * 100 : 0;

  const savingRate =
    totalIncome > 0
      ? ((totalIncome - totalExpense) / totalIncome) * 100
      : 0;

  // PREDIKSI AKHIR PERIODE
  const totalCycleDays =
    cycleStart && cycleEnd
      ? dateDifference(cycleStart, cycleEnd) + 1
      : 0;

  const elapsedDays =
    cycleStart && today && totalCycleDays > 0
      ? Math.min(totalCycleDays, dateDifference(cycleStart, today) + 1)
      : 0;

  const remainingDays = Math.max(0, totalCycleDays - elapsedDays);

  const averageDailyIncome =
    elapsedDays > 0 ? totalIncome / elapsedDays : 0;

  const averageDailyExpense =
    elapsedDays > 0
      ? (totalExpense + totalInvestmentAllocation) / elapsedDays
      : 0;

  const projectedIncome = averageDailyIncome * totalCycleDays;
  const projectedExpense = averageDailyExpense * totalCycleDays;
  const projectedNetCashflow = projectedIncome - projectedExpense;

  const projectedEndingBalance =
    totalBalance + (projectedNetCashflow - netCashflow);

  const hasEnoughDataForForecast =
    elapsedDays > 0 &&
    currentTransactions.some(
      (item) => item.type === "income" || item.type === "expense"
    );

  const forecastStatus =
    projectedNetCashflow > 0
      ? "Diperkirakan surplus"
      : projectedNetCashflow < 0
        ? "Diperkirakan defisit"
        : "Diperkirakan seimbang";

  // GRAFIK MINGGUAN
  const weeklyChart = useMemo<ChartItem[]>(() => {
    if (!today) return [];

    const currentDate = new Date(today + "T00:00:00");
    const currentWeekStart = getWeekStart(currentDate);

    const weeks: ChartItem[] = Array.from({ length: 5 }, (_, index) => {
      const start = new Date(currentWeekStart);

      start.setDate(start.getDate() - (4 - index) * 7);

      const end = new Date(start);
      end.setDate(end.getDate() + 6);

      return {
        label: `${start.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
        })}–${end.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "short",
        })}`,
        income: 0,
        expense: 0,
      };
    });

    transactions.forEach((item) => {
      if (item.transaction_date > today) return;

      const date = new Date(item.transaction_date + "T00:00:00");

      const difference = Math.floor(
        (currentWeekStart.getTime() - getWeekStart(date).getTime()) /
          604800000
      );

      const index = 4 - difference;

      if (index < 0 || index > 4) return;

      if (item.type === "income") {
        weeks[index].income += Number(item.amount || 0);
      }

      if (item.type === "expense" && !isInvestmentTransaction(item)) {
        weeks[index].expense += Number(item.amount || 0);
      }
    });

    return weeks;
  }, [transactions, today]);

  // GRAFIK BULANAN
  const monthlyChart = useMemo<ChartItem[]>(() => {
    if (!today) return [];

    const currentDate = new Date(today + "T00:00:00");

    const months: ChartItem[] = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(
        currentDate.getFullYear(),
        currentDate.getMonth() - 5 + index,
        1
      );

      return {
        label: date.toLocaleDateString("id-ID", {
          month: "short",
          year: "2-digit",
        }),
        income: 0,
        expense: 0,
      };
    });

    transactions.forEach((item) => {
      if (item.transaction_date > today) return;

      const date = new Date(item.transaction_date + "T00:00:00");

      const difference =
        (currentDate.getFullYear() - date.getFullYear()) * 12 +
        currentDate.getMonth() -
        date.getMonth();

      const index = 5 - difference;

      if (index < 0 || index > 5) return;

      if (item.type === "income") {
        months[index].income += Number(item.amount || 0);
      }

      if (item.type === "expense" && !isInvestmentTransaction(item)) {
        months[index].expense += Number(item.amount || 0);
      }
    });

    return months;
  }, [transactions, today]);

  // GRAFIK PERIODE GAJI
  const payCycleChart = useMemo<ChartItem[]>(() => {
    const weeks: ChartItem[] = Array.from({ length: 5 }, (_, index) => ({
      label: `Minggu ${index + 1}`,
      income: 0,
      expense: 0,
    }));

    currentTransactions.forEach((item) => {
      const difference = dateDifference(
        cycleStart,
        item.transaction_date
      );

      const index = Math.min(4, Math.floor(difference / 7));

      if (item.type === "income") {
        weeks[index].income += Number(item.amount || 0);
      }

      if (item.type === "expense" && !isInvestmentTransaction(item)) {
        weeks[index].expense += Number(item.amount || 0);
      }
    });

    return weeks;
  }, [currentTransactions, cycleStart]);

  const chartData =
    chartPeriod === "Mingguan"
      ? weeklyChart
      : chartPeriod === "Bulanan"
        ? monthlyChart
        : payCycleChart;

  const chartMaximum = Math.max(
    1,
    ...chartData.flatMap((item) => [item.income, item.expense])
  );

  function getWalletName(id: string | null) {
    if (!id) return "Dompet tidak tersedia";

    return wallets.find((wallet) => wallet.id === id)?.name || "Dompet";
  }

  // LOADING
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

  // DASHBOARD
  return (
    <main className="min-h-screen bg-[#f6f7fb] text-slate-800 md:flex">
      {/* SIDEBAR */}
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

      {/* KONTEN */}
      <section className="min-w-0 flex-1 p-4 pb-24 md:p-8">
        {/* HEADER */}
        <header className="mb-8 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm text-slate-500">
              Selamat datang kembali 👋
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Dashboard
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ringkasan dan analisis keuangan pribadi
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs text-slate-400">Login sebagai</p>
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

        {/* TOTAL ASET */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl bg-blue-600 p-6 text-white shadow-sm sm:col-span-2 xl:col-span-1">
            <p className="text-sm text-blue-100">Total Aset</p>
            <h3 className="mt-3 break-words text-3xl font-bold">
              {formatRupiah(totalAssets)}
            </h3>
            <p className="mt-3 text-xs text-blue-100">
              Dompet + investasi + uang yang belum kembali
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Saldo Dompet</p>
            <h3 className="mt-3 break-words text-xl font-bold text-slate-900">
              {formatRupiah(totalBalance)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              {wallets.length} dompet terdaftar
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Nilai Investasi</p>
            <h3 className="mt-3 break-words text-xl font-bold text-blue-700">
              {formatRupiah(totalInvestmentValue)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Nilai saat ini yang dicatat
            </p>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Uang Belum Kembali</p>
            <h3 className="mt-3 break-words text-xl font-bold text-orange-600">
              {formatRupiah(totalMoneyOutRemaining)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Pinjaman dan reimburse
            </p>
          </div>
        </div>

        <p className="mb-6 text-xs leading-5 text-slate-400">
          Total aset merupakan estimasi berdasarkan saldo dompet, nilai
          investasi yang dicatat, dan piutang yang belum kembali. Belum
          dikurangi kewajiban atau utang pribadi.
        </p>

        {/* PEMASUKAN DAN PENGELUARAN */}
        <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Pemasukan</p>
              <span className="rounded-xl bg-green-50 p-2 text-green-600">
                ↙
              </span>
            </div>
            <h3 className="mt-4 break-words text-2xl font-bold text-green-600">
              {formatRupiah(totalIncome)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Periode {periodLabel || "..."}
            </p>
            <Comparison
              current={totalIncome}
              previous={previousPeriod.income}
            />
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">
                Pengeluaran Konsumtif
              </p>
              <span className="rounded-xl bg-red-50 p-2 text-red-500">
                ↗
              </span>
            </div>
            <h3 className="mt-4 break-words text-2xl font-bold text-red-500">
              {formatRupiah(totalExpense)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Tidak termasuk alokasi investasi
            </p>
            <Comparison
              current={totalExpense}
              previous={previousPeriod.expense}
              lowerIsBetter
            />
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-500">Alokasi Investasi</p>
              <span className="rounded-xl bg-purple-50 p-2 text-purple-600">
                ↗
              </span>
            </div>
            <h3 className="mt-4 break-words text-2xl font-bold text-purple-600">
              {formatRupiah(totalInvestmentAllocation)}
            </h3>
            <p className="mt-2 text-xs text-slate-400">
              Pembelian investasi periode ini
            </p>
            <Comparison
              current={totalInvestmentAllocation}
              previous={previousPeriod.investment}
            />
          </div>
        </div>

        {/* PERBANDINGAN PERIODE */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="font-bold text-slate-900">
              Perbandingan Periode Gaji
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Periode saat ini dibandingkan dengan periode sebelumnya
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Arus Kas Bersih Saat Ini
              </p>
              <p
                className={`mt-2 break-words text-xl font-bold ${
                  netCashflow >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatRupiah(netCashflow)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Pemasukan dikurangi konsumsi dan investasi
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Arus Kas Bersih Periode Sebelumnya
              </p>
              <p
                className={`mt-2 break-words text-xl font-bold ${
                  previousPeriod.net >= 0
                    ? "text-green-600"
                    : "text-red-600"
                }`}
              >
                {formatRupiah(previousPeriod.net)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {previousCycleStart && previousCycleEnd
                  ? `${formatDate(previousCycleStart)} – ${formatDate(previousCycleEnd)}`
                  : "Data periode sebelumnya"}
              </p>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-slate-100 p-4">
            <p className="text-xs text-slate-500">
              Rasio sisa pemasukan
            </p>
            <p
              className={`mt-2 text-2xl font-bold ${
                savingRate >= 0 ? "text-green-600" : "text-red-600"
              }`}
            >
              {savingRate.toFixed(1)}%
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Persentase pemasukan setelah pengeluaran konsumtif. Alokasi
              investasi tetap dihitung sebagai pembentukan aset.
            </p>
          </div>
        </div>

        {/* ANALISIS KEUANGAN */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="font-bold text-slate-900">
              Analisis Keuangan
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Gambaran penggunaan pemasukan pada periode berjalan
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">Arus Kas Bersih</p>
              <p
                className={`mt-2 break-words text-xl font-bold ${
                  netCashflow >= 0 ? "text-green-600" : "text-red-600"
                }`}
              >
                {formatRupiah(netCashflow)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Setelah konsumsi dan alokasi investasi
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Rasio Pengeluaran Konsumtif
              </p>
              <p className="mt-2 text-xl font-bold text-orange-600">
                {expenseRatio.toFixed(1)}%
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full ${
                    expenseRatio > 100
                      ? "bg-red-500"
                      : "bg-orange-500"
                  }`}
                  style={{ width: `${Math.min(100, expenseRatio)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-400">
                Dari total pemasukan periode ini
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs text-slate-500">
                Rata-rata Pengeluaran Konsumtif Harian
              </p>
              <p className="mt-2 break-words text-xl font-bold text-red-600">
                {formatRupiah(
                  elapsedDays > 0 ? totalExpense / elapsedDays : 0
                )}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Berdasarkan {elapsedDays} hari berjalan
              </p>
            </div>
          </div>

          {totalIncome === 0 && (
            <p className="mt-4 rounded-lg bg-blue-50 p-3 text-xs text-blue-700">
              Belum ada pemasukan pada periode ini. Rasio keuangan akan
              dihitung setelah transaksi pemasukan dicatat.
            </p>
          )}
        </div>

        {/* KOMPOSISI ASET */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h3 className="font-bold text-slate-900">Komposisi Aset</h3>
            <p className="mt-1 text-xs text-slate-400">
              Persebaran aset berdasarkan data yang tercatat
            </p>
          </div>

          {totalAssets <= 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Belum ada aset yang dapat ditampilkan.
            </p>
          ) : (
            <div className="space-y-5">
              {[
                {
                  name: "Saldo Dompet",
                  value: totalBalance,
                  color: "bg-blue-500",
                },
                {
                  name: "Investasi",
                  value: totalInvestmentValue,
                  color: "bg-purple-500",
                },
                {
                  name: "Uang Belum Kembali",
                  value: totalMoneyOutRemaining,
                  color: "bg-orange-500",
                },
              ].map((item) => {
                const percentage = (item.value / totalAssets) * 100;

                return (
                  <div key={item.name}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-slate-700">
                        {item.name}
                      </span>
                      <div className="text-right">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatRupiah(item.value)}
                        </span>
                        <span className="ml-2 text-xs text-slate-400">
                          {percentage.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${item.color}`}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* PREDIKSI */}
        <div className="mb-6 rounded-2xl border border-blue-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Prediksi Akhir Periode Gaji
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Estimasi berdasarkan rata-rata transaksi harian
              </p>
            </div>
            <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
              {remainingDays} hari tersisa
            </span>
          </div>

          {hasEnoughDataForForecast ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-xs text-blue-600">
                    Prediksi Arus Kas Bersih
                  </p>
                  <p
                    className={`mt-2 break-words text-xl font-bold ${
                      projectedNetCashflow >= 0
                        ? "text-green-700"
                        : "text-red-600"
                    }`}
                  >
                    {formatRupiah(projectedNetCashflow)}
                  </p>
                  <p className="mt-1 text-xs text-blue-600">
                    {forecastStatus}
                  </p>
                </div>

                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">
                    Prediksi Total Saldo Akhir
                  </p>
                  <p
                    className={`mt-2 break-words text-xl font-bold ${
                      projectedEndingBalance >= 0
                        ? "text-slate-900"
                        : "text-red-600"
                    }`}
                  >
                    {formatRupiah(projectedEndingBalance)}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Estimasi saldo seluruh dompet
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <span className="text-xs text-slate-500">
                    Prediksi pemasukan
                  </span>
                  <span className="text-sm font-semibold text-green-600">
                    {formatRupiah(projectedIncome)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-slate-100 p-3">
                  <span className="text-xs text-slate-500">
                    Prediksi arus keluar
                  </span>
                  <span className="text-sm font-semibold text-red-600">
                    {formatRupiah(projectedExpense)}
                  </span>
                </div>
              </div>

              <p className="mt-4 text-xs leading-5 text-slate-400">
                Prediksi arus keluar mencakup pengeluaran konsumtif dan
                alokasi investasi. Hasil aktual dapat berbeda jika pola
                transaksi berubah.
              </p>
            </>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
              Belum cukup data transaksi pemasukan atau pengeluaran untuk
              membuat prediksi. Catat transaksi terlebih dahulu.
            </p>
          )}
        </div>

        {/* KATEGORI PENGELUARAN */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Pengeluaran per Kategori
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Pengeluaran konsumtif terbesar pada periode ini
              </p>
            </div>
            <Link
              href="/transaksi"
              className="text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Lihat transaksi →
            </Link>
          </div>

          {topExpenseCategories.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Belum ada pengeluaran pada periode ini.
            </p>
          ) : (
            <div className="space-y-5">
              {topExpenseCategories.map((category) => (
                <div key={category.name}>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-700">
                      {category.name}
                    </span>
                    <div className="text-right">
                      <span className="text-sm font-semibold text-slate-900">
                        {formatRupiah(category.amount)}
                      </span>
                      <span className="ml-2 text-xs text-slate-400">
                        {category.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-500 transition-all"
                      style={{
                        width: `${Math.min(100, category.percentage)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {expenseCategories.length > 5 && (
            <p className="mt-4 text-xs text-slate-400">
              Menampilkan 5 kategori terbesar dari{" "}
              {expenseCategories.length} kategori.
            </p>
          )}
        </div>

        {/* UANG DI LUAR */}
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
              <p className="text-xs text-green-600">
                Sudah Dikembalikan
              </p>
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

        {/* INVESTASI */}
        <div className="mb-6 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-900">
                Ringkasan Investasi
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                Nilai seluruh portofolio investasi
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
                    Number(item.current_value || 0) -
                    Number(item.invested_amount || 0);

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
                        {formatRupiah(Number(item.current_value || 0))}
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

        {/* GRAFIK DAN AKSI CEPAT */}
        <div className="mb-6 grid gap-6 xl:grid-cols-3">
          <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm xl:col-span-2">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="font-bold text-slate-900">
                  Grafik Pemasukan & Pengeluaran
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  {chartPeriod === "Mingguan"
                    ? "Perbandingan lima minggu kalender terakhir"
                    : chartPeriod === "Bulanan"
                      ? "Perbandingan enam bulan terakhir"
                      : `Periode gaji ${periodLabel}`}
                </p>
              </div>

              <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
                {(
                  ["Mingguan", "Bulanan", "Periode Gaji"] as ChartPeriod[]
                ).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setChartPeriod(period)}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                      chartPeriod === period
                        ? "bg-white text-blue-700 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {period === "Periode Gaji" ? "Gaji" : period}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5 flex flex-wrap gap-5 text-xs">
              <span className="flex items-center gap-2 text-slate-500">
                <span className="h-3 w-3 rounded-sm bg-green-500" />
                Pemasukan
              </span>
              <span className="flex items-center gap-2 text-slate-500">
                <span className="h-3 w-3 rounded-sm bg-red-400" />
                Pengeluaran konsumtif
              </span>
            </div>

            <div className="flex h-56 items-end justify-around gap-2 border-b border-slate-100 pb-2">
              {chartData.map((item, index) => (
                <div
                  key={`${chartPeriod}-${item.label}-${index}`}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  <div className="flex h-full w-full items-end justify-center gap-1">
                    <div
                      title={`Pemasukan: ${formatRupiah(item.income)}`}
                      className="w-5 max-w-[40%] rounded-t-md bg-green-500 transition-all duration-300"
                      style={{
                        height:
                          item.income === 0
                            ? 0
                            : `${Math.max(
                                3,
                                (item.income / chartMaximum) * 100
                              )}%`,
                      }}
                    />
                    <div
                      title={`Pengeluaran: ${formatRupiah(item.expense)}`}
                      className="w-5 max-w-[40%] rounded-t-md bg-red-400 transition-all duration-300"
                      style={{
                        height:
                          item.expense === 0
                            ? 0
                            : `${Math.max(
                                3,
                                (item.expense / chartMaximum) * 100
                              )}%`,
                      }}
                    />
                  </div>
                  <p className="mt-3 w-full truncate text-center text-[10px] text-slate-400 sm:text-xs">
                    {item.label}
                  </p>
                </div>
              ))}
            </div>

            {chartData.every(
              (item) => item.income === 0 && item.expense === 0
            ) && (
              <p className="mt-4 text-center text-xs text-slate-400">
                Belum ada transaksi pada rentang grafik ini.
              </p>
            )}

            <p className="mt-4 text-xs leading-5 text-slate-400">
              Grafik menampilkan pengeluaran konsumtif. Alokasi investasi
              ditampilkan secara terpisah agar tidak tercampur dengan
              konsumsi. Transfer antar-dompet tidak dihitung sebagai
              pemasukan atau pengeluaran.
            </p>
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
                    {formatRupiah(Number(wallet.balance || 0))}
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

          {currentTransactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Belum ada transaksi pada periode ini.
            </p>
          ) : (
            <div className="space-y-4">
              {currentTransactions.slice(0, 5).map((transaction) => (
                <div
                  key={transaction.id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-50 text-xl">
                      {transaction.type === "income"
                        ? "💰"
                        : transaction.type === "expense"
                          ? isInvestmentTransaction(transaction)
                            ? "📈"
                            : "💸"
                          : "⇄"}
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-slate-800">
                        {transaction.description ||
                          transaction.category ||
                          "Transaksi"}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {transaction.category || "Tanpa kategori"} ·{" "}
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
                          ? isInvestmentTransaction(transaction)
                            ? "text-purple-600"
                            : "text-red-500"
                          : "text-blue-600"
                    }`}
                  >
                    {transaction.type === "income"
                      ? "+"
                      : transaction.type === "expense"
                        ? "-"
                        : "⇄ "}
                    {formatRupiah(Number(transaction.amount || 0))}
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