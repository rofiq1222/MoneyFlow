
"use client";

import { useEffect, useMemo, useState } from "react";
import ExcelJS from "exceljs";
import { createClient } from "@/utils/supabase/client";

type Transaction = {
  id: string;
  wallet_id: string;
  to_wallet_id: string | null;
  type: "income" | "expense" | "transfer";
  amount: number;
  category: string | null;
  description: string | null;
  transaction_date: string;
};

type Wallet = {
  id: string;
  name: string;
};

type Investment = {
  id: string;
  name: string;
  investment_type: string;
  invested_amount: number;
  current_value: number;
};

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const today = new Date();

const localDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function ReportsPage() {
  const [supabase] = useState(() => createClient());

  const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);

  const [startDate, setStartDate] = useState(localDate(firstDay));
  const [endDate, setEndDate] = useState(localDate(today));

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [investments, setInvestments] = useState<Investment[]>([]);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate]);

  async function loadReport() {
    if (startDate > endDate) {
      setErrorMessage("Tanggal awal tidak boleh melebihi tanggal akhir.");
      setTransactions([]);
      setLoading(false);
      return;
    }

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

    const [transactionResult, walletResult, investmentResult] =
      await Promise.all([
        supabase
          .from("transactions")
          .select(
            "id, wallet_id, to_wallet_id, type, amount, category, description, transaction_date"
          )
          .eq("user_id", user.id)
          .gte("transaction_date", startDate)
          .lte("transaction_date", endDate)
          .order("transaction_date", { ascending: false }),

        supabase
          .from("wallets")
          .select("id, name")
          .eq("user_id", user.id),

        supabase
          .from("investments")
          .select("id, name, investment_type, invested_amount, current_value")
          .eq("user_id", user.id),
      ]);

    if (transactionResult.error) {
      setErrorMessage(transactionResult.error.message);
      setTransactions([]);
    } else {
      setTransactions((transactionResult.data || []) as Transaction[]);
    }

    if (walletResult.error) {
      setErrorMessage(walletResult.error.message);
      setWallets([]);
    } else {
      setWallets((walletResult.data || []) as Wallet[]);
    }

    if (investmentResult.error) {
      setErrorMessage(investmentResult.error.message);
      setInvestments([]);
    } else {
      setInvestments((investmentResult.data || []) as Investment[]);
    }

    setLoading(false);
  }

  const income = useMemo(
    () =>
      transactions
        .filter((item) => item.type === "income")
        .reduce((total, item) => total + Number(item.amount), 0),
    [transactions]
  );

  const expense = useMemo(
    () =>
      transactions
        .filter((item) => item.type === "expense")
        .reduce((total, item) => total + Number(item.amount), 0),
    [transactions]
  );

  const transfer = useMemo(
    () =>
      transactions
        .filter((item) => item.type === "transfer")
        .reduce((total, item) => total + Number(item.amount), 0),
    [transactions]
  );

  const cashFlow = income - expense;

  const totalInvested = investments.reduce(
    (total, item) => total + Number(item.invested_amount || 0),
    0
  );

  const totalInvestmentValue = investments.reduce(
    (total, item) => total + Number(item.current_value || 0),
    0
  );

  const investmentProfit = totalInvestmentValue - totalInvested;

  const categorySummary = useMemo(() => {
    const summary: Record<string, number> = {};

    transactions
      .filter((item) => item.type === "expense")
      .forEach((item) => {
        const category = item.category || "Lainnya";
        summary[category] =
          (summary[category] || 0) + Number(item.amount);
      });

    return Object.entries(summary).sort((a, b) => b[1] - a[1]);
  }, [transactions]);

  const walletSummary = useMemo(() => {
    return wallets.map((wallet) => {
      const walletTransactions = transactions.filter(
        (item) =>
          item.wallet_id === wallet.id &&
          (item.type === "income" || item.type === "expense")
      );

      const walletIncome = walletTransactions
        .filter((item) => item.type === "income")
        .reduce((total, item) => total + Number(item.amount), 0);

      const walletExpense = walletTransactions
        .filter((item) => item.type === "expense")
        .reduce((total, item) => total + Number(item.amount), 0);

      return {
        name: wallet.name,
        income: walletIncome,
        expense: walletExpense,
        difference: walletIncome - walletExpense,
      };
    });
  }, [wallets, transactions]);

  async function downloadExcel() {
    if (loading || exporting) return;

    setExporting(true);

    try {
      const workbook = new ExcelJS.Workbook();

      workbook.creator = "MoneyFlow";
      workbook.subject = "Laporan Keuangan Pribadi";
      workbook.title = "Laporan Keuangan MoneyFlow";
      workbook.company = "MoneyFlow";
      workbook.created = new Date();

      const currencyFormat = '"Rp" #,##0;[Red]-"Rp" #,##0';
      const headerColor = "FF1F4E78";
      const lightBlue = "FFD9EAF7";
      const borderColor = "FFD9E1F2";

      function addTitle(
        sheet: ExcelJS.Worksheet,
        title: string,
        columnCount: number
      ) {
        sheet.mergeCells(1, 1, 1, columnCount);

        const cell = sheet.getCell(1, 1);
        cell.value = title;
        cell.font = {
          name: "Arial",
          size: 16,
          bold: true,
          color: { argb: "FFFFFFFF" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: headerColor },
        };
        cell.alignment = {
          horizontal: "center",
          vertical: "middle",
        };

        sheet.getRow(1).height = 35;
      }

      function styleHeader(
        sheet: ExcelJS.Worksheet,
        rowNumber: number
      ) {
        const row = sheet.getRow(rowNumber);

        row.height = 25;

        row.eachCell((cell) => {
          cell.font = {
            name: "Arial",
            bold: true,
            color: { argb: "FFFFFFFF" },
          };

          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: headerColor },
          };

          cell.alignment = {
            horizontal: "center",
            vertical: "middle",
            wrapText: true,
          };

          cell.border = {
            bottom: {
              style: "thin",
              color: { argb: borderColor },
            },
          };
        });
      }

      function styleDataRows(
        sheet: ExcelJS.Worksheet,
        startRow: number,
        endRow: number,
        columnCount: number
      ) {
        for (let rowNumber = startRow; rowNumber <= endRow; rowNumber++) {
          const row = sheet.getRow(rowNumber);

          row.height = 22;

          for (let col = 1; col <= columnCount; col++) {
            const cell = row.getCell(col);

            cell.font = {
              name: "Arial",
              size: 10,
              color: { argb: "FF333333" },
            };

            cell.alignment = {
              vertical: "middle",
            };

            cell.border = {
              bottom: {
                style: "hair",
                color: { argb: borderColor },
              },
            };

            if (rowNumber % 2 === 0) {
              cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFF3F6FA" },
              };
            }
          }
        }
      }

      function finishSheet(sheet: ExcelJS.Worksheet) {
        sheet.eachRow((row) => {
          row.eachCell((cell) => {
            if (!cell.alignment?.vertical) {
              cell.alignment = {
                ...cell.alignment,
                vertical: "middle",
              };
            }
          });
        });

        sheet.properties.defaultRowHeight = 21;
      }

      // ==================================
      // SHEET 1: RINGKASAN
      // ==================================

      const summarySheet = workbook.addWorksheet("Ringkasan");

      summarySheet.columns = [
        { width: 36 },
        { width: 28 },
      ];

      addTitle(summarySheet, "LAPORAN KEUANGAN MONEYFLOW", 2);

      summarySheet.addRow([]);
      summarySheet.addRow(["Periode Laporan", `${startDate} sampai ${endDate}`]);
      summarySheet.addRow([]);
      summarySheet.addRow(["RINGKASAN KEUANGAN", "NILAI"]);

      styleHeader(summarySheet, 5);

      const summaryRows = [
        ["Total Pemasukan", income],
        ["Total Pengeluaran", expense],
        ["Arus Kas Bersih", cashFlow],
        ["Total Transfer", transfer],
        ["Total Modal Investasi", totalInvested],
        ["Nilai Investasi Saat Ini", totalInvestmentValue],
        ["Keuntungan / Kerugian Investasi", investmentProfit],
      ];

      summaryRows.forEach(([label, amount]) => {
        summarySheet.addRow([label, amount]);
      });

      styleDataRows(summarySheet, 6, 12, 2);

      for (let row = 6; row <= 12; row++) {
        summarySheet.getCell(row, 2).numFmt = currencyFormat;
        summarySheet.getCell(row, 2).font = {
          name: "Arial",
          bold: true,
          color: { argb: "FF1F2937" },
        };
      }

      summarySheet.getCell("A6").font = {
        bold: true,
        color: { argb: "FF15803D" },
      };

      summarySheet.getCell("A7").font = {
        bold: true,
        color: { argb: "FFDC2626" },
      };

      summarySheet.getCell("A8").font = {
        bold: true,
        color: { argb: "FF2563EB" },
      };

      summarySheet.views = [{ state: "frozen", ySplit: 5 }];

      // ==================================
      // SHEET 2: TRANSAKSI
      // ==================================

      const transactionSheet = workbook.addWorksheet("Transaksi");

      transactionSheet.columns = [
        { width: 16 },
        { width: 18 },
        { width: 20 },
        { width: 35 },
        { width: 23 },
        { width: 23 },
        { width: 22 },
      ];

      addTitle(transactionSheet, "RINCIAN TRANSAKSI MONEYFLOW", 7);

      transactionSheet.addRow([]);
      transactionSheet.addRow([
        "Tanggal",
        "Jenis",
        "Kategori",
        "Keterangan",
        "Dompet Asal",
        "Dompet Tujuan",
        "Jumlah",
      ]);

      styleHeader(transactionSheet, 3);

      transactions.forEach((item) => {
        const sourceWallet =
          wallets.find((wallet) => wallet.id === item.wallet_id)?.name || "-";

        const destinationWallet = item.to_wallet_id
          ? wallets.find((wallet) => wallet.id === item.to_wallet_id)?.name || "-"
          : "-";

        transactionSheet.addRow([
          item.transaction_date,
          item.type === "income"
            ? "Pemasukan"
            : item.type === "expense"
              ? "Pengeluaran"
              : "Transfer",
          item.category || "-",
          item.description || "-",
          sourceWallet,
          destinationWallet,
          Number(item.amount),
        ]);
      });

      if (transactions.length > 0) {
        styleDataRows(
          transactionSheet,
          4,
          3 + transactions.length,
          7
        );

        transactionSheet.getColumn(7).numFmt = currencyFormat;

        transactionSheet.autoFilter = {
          from: "A3",
          to: "G3",
        };
      }

      transactionSheet.views = [{ state: "frozen", ySplit: 3 }];

      if (transactions.length === 0) {
        transactionSheet.addRow([
          "Belum ada transaksi pada periode ini.",
        ]);
      }

      // ==================================
      // SHEET 3: KATEGORI
      // ==================================

      const categorySheet = workbook.addWorksheet("Kategori");

      categorySheet.columns = [
        { width: 32 },
        { width: 28 },
      ];

      addTitle(categorySheet, "PENGELUARAN PER KATEGORI", 2);

      categorySheet.addRow([]);
      categorySheet.addRow(["Kategori", "Jumlah Pengeluaran"]);

      styleHeader(categorySheet, 3);

      categorySummary.forEach(([category, amount]) => {
        categorySheet.addRow([category, amount]);
      });

      if (categorySummary.length > 0) {
        styleDataRows(
          categorySheet,
          4,
          3 + categorySummary.length,
          2
        );

        categorySheet.getColumn(2).numFmt = currencyFormat;
        categorySheet.autoFilter = {
          from: "A3",
          to: "B3",
        };
      } else {
        categorySheet.addRow(["Belum ada pengeluaran.", 0]);
      }

      categorySheet.views = [{ state: "frozen", ySplit: 3 }];

      // ==================================
      // SHEET 4: DOMPET
      // ==================================

      const walletSheet = workbook.addWorksheet("Dompet");

      walletSheet.columns = [
        { width: 30 },
        { width: 24 },
        { width: 24 },
        { width: 24 },
      ];

      addTitle(walletSheet, "RINGKASAN DOMPET", 4);

      walletSheet.addRow([]);
      walletSheet.addRow([
        "Nama Dompet",
        "Pemasukan",
        "Pengeluaran",
        "Selisih",
      ]);

      styleHeader(walletSheet, 3);

      walletSummary.forEach((wallet) => {
        walletSheet.addRow([
          wallet.name,
          wallet.income,
          wallet.expense,
          wallet.difference,
        ]);
      });

      if (walletSummary.length > 0) {
        styleDataRows(
          walletSheet,
          4,
          3 + walletSummary.length,
          4
        );

        for (let col = 2; col <= 4; col++) {
          walletSheet.getColumn(col).numFmt = currencyFormat;
        }

        walletSheet.autoFilter = {
          from: "A3",
          to: "D3",
        };
      } else {
        walletSheet.addRow(["Belum ada dompet.", 0, 0, 0]);
      }

      walletSheet.views = [{ state: "frozen", ySplit: 3 }];

      // ==================================
      // SHEET 5: INVESTASI
      // ==================================

      const investmentSheet = workbook.addWorksheet("Investasi");

      investmentSheet.columns = [
        { width: 30 },
        { width: 23 },
        { width: 24 },
        { width: 24 },
        { width: 24 },
      ];

      addTitle(investmentSheet, "RINGKASAN INVESTASI MONEYFLOW", 5);

      investmentSheet.addRow([]);
      investmentSheet.addRow([
        "Nama Investasi",
        "Jenis",
        "Modal",
        "Nilai Sekarang",
        "Untung / Rugi",
      ]);

      styleHeader(investmentSheet, 3);

      investments.forEach((item) => {
        const invested = Number(item.invested_amount || 0);
        const current = Number(item.current_value || 0);

        investmentSheet.addRow([
          item.name,
          item.investment_type,
          invested,
          current,
          current - invested,
        ]);
      });

      if (investments.length > 0) {
        styleDataRows(
          investmentSheet,
          4,
          3 + investments.length,
          5
        );

        for (let col = 3; col <= 5; col++) {
          investmentSheet.getColumn(col).numFmt = currencyFormat;
        }

        investmentSheet.autoFilter = {
          from: "A3",
          to: "E3",
        };
      } else {
        investmentSheet.addRow([
          "Belum ada investasi.",
          "-",
          0,
          0,
          0,
        ]);
      }

      investmentSheet.views = [{ state: "frozen", ySplit: 3 }];

      // ==================================
      // FORMAT AKHIR
      // ==================================

      workbook.eachSheet((sheet) => {
        finishSheet(sheet);
      });

      // ==================================
      // DOWNLOAD FILE XLSX
      // ==================================

      const buffer = await workbook.xlsx.writeBuffer();

      const blob = new Blob([new Uint8Array(buffer)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `Laporan-MoneyFlow-${startDate}-${endDate}.xlsx`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      console.error("Gagal mengekspor Excel:", error);
      alert("Gagal membuat file Excel. Silakan coba kembali.");
    } finally {
      setExporting(false);
    }
  }

  const cardStyle =
    "rounded-2xl border border-gray-200 bg-white p-5 shadow-sm";

  const mutedText = "text-sm text-gray-500";

  return (
    <main className="min-h-screen bg-gray-50 p-4 text-gray-900 md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold">Laporan Keuangan</h1>
            <p className="mt-1 text-sm text-gray-500">
              Ringkasan dan analisis keuangan MoneyFlow.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => void downloadExcel()}
              disabled={loading || exporting}
              className="rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exporting
                ? "Menyiapkan Excel..."
                : "↓ Ekspor Excel (.xlsx)"}
            </button>

            <button
              onClick={() => window.print()}
              className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-gray-100"
            >
              Cetak Laporan
            </button>
          </div>
        </div>

        <section className={`${cardStyle} print:hidden`}>
          <h2 className="mb-4 font-semibold">Pilih Periode Laporan</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm text-gray-600">
                Dari tanggal
              </label>
              <input
                type="date"
                value={startDate}
                max={endDate}
                onChange={(event) => setStartDate(event.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm text-gray-600">
                Sampai tanggal
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(event) => setEndDate(event.target.value)}
                className="w-full rounded-xl border border-gray-300 px-3 py-2.5"
              />
            </div>
          </div>
        </section>

        {errorMessage && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {errorMessage}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-gray-500">
            Memuat laporan...
          </div>
        ) : (
          <>
            <div>
              <h2 className="mb-3 text-lg font-bold">Ringkasan Arus Kas</h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className={cardStyle}>
                  <p className={mutedText}>Total Pemasukan</p>
                  <p className="mt-2 text-xl font-bold text-green-600">
                    {formatRupiah(income)}
                  </p>
                </div>

                <div className={cardStyle}>
                  <p className={mutedText}>Total Pengeluaran</p>
                  <p className="mt-2 text-xl font-bold text-red-600">
                    {formatRupiah(expense)}
                  </p>
                </div>

                <div className={cardStyle}>
                  <p className={mutedText}>Arus Kas Bersih</p>
                  <p
                    className={`mt-2 text-xl font-bold ${
                      cashFlow >= 0 ? "text-blue-600" : "text-red-600"
                    }`}
                  >
                    {formatRupiah(cashFlow)}
                  </p>
                </div>

                <div className={cardStyle}>
                  <p className={mutedText}>Total Transfer</p>
                  <p className="mt-2 text-xl font-bold text-gray-800">
                    {formatRupiah(transfer)}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section className={cardStyle}>
                <h2 className="mb-4 font-bold">Pengeluaran per Kategori</h2>

                {categorySummary.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    Belum ada pengeluaran pada periode ini.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {categorySummary.map(([category, amount]) => {
                      const percentage =
                        expense > 0 ? (amount / expense) * 100 : 0;

                      return (
                        <div key={category}>
                          <div className="mb-1 flex justify-between gap-3 text-sm">
                            <span className="font-medium">{category}</span>
                            <span className="text-gray-600">
                              {formatRupiah(amount)}
                            </span>
                          </div>

                          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full bg-blue-500"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>

                          <p className="mt-1 text-right text-xs text-gray-400">
                            {percentage.toFixed(1)}%
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className={cardStyle}>
                <h2 className="mb-4 font-bold">Ringkasan Dompet</h2>

                {walletSummary.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    Belum ada dompet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {walletSummary.map((wallet) => (
                      <div
                        key={wallet.name}
                        className="border-b border-gray-100 pb-3 last:border-0"
                      >
                        <p className="mb-2 font-semibold">{wallet.name}</p>

                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <p className="text-xs text-gray-500">Pemasukan</p>
                            <p className="font-medium text-green-600">
                              {formatRupiah(wallet.income)}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-gray-500">
                              Pengeluaran
                            </p>
                            <p className="font-medium text-red-600">
                              {formatRupiah(wallet.expense)}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            <section className={cardStyle}>
              <h2 className="mb-4 font-bold">Ringkasan Investasi</h2>

              <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className={mutedText}>Total Modal</p>
                  <p className="mt-1 font-bold">
                    {formatRupiah(totalInvested)}
                  </p>
                </div>

                <div>
                  <p className={mutedText}>Nilai Sekarang</p>
                  <p className="mt-1 font-bold">
                    {formatRupiah(totalInvestmentValue)}
                  </p>
                </div>

                <div>
                  <p className={mutedText}>Untung / Rugi</p>
                  <p
                    className={`mt-1 font-bold ${
                      investmentProfit >= 0
                        ? "text-green-600"
                        : "text-red-600"
                    }`}
                  >
                    {formatRupiah(investmentProfit)}
                  </p>
                </div>
              </div>

              {investments.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="border-b bg-gray-50 text-gray-500">
                      <tr>
                        <th className="p-3">Investasi</th>
                        <th className="p-3">Jenis</th>
                        <th className="p-3">Modal</th>
                        <th className="p-3">Nilai Sekarang</th>
                        <th className="p-3">Untung/Rugi</th>
                      </tr>
                    </thead>

                    <tbody>
                      {investments.map((item) => {
                        const profit =
                          Number(item.current_value) -
                          Number(item.invested_amount);

                        return (
                          <tr key={item.id} className="border-b last:border-0">
                            <td className="p-3 font-medium">{item.name}</td>
                            <td className="p-3">{item.investment_type}</td>
                            <td className="p-3">
                              {formatRupiah(Number(item.invested_amount))}
                            </td>
                            <td className="p-3">
                              {formatRupiah(Number(item.current_value))}
                            </td>
                            <td
                              className={`p-3 font-medium ${
                                profit >= 0
                                  ? "text-green-600"
                                  : "text-red-600"
                              }`}
                            >
                              {formatRupiah(profit)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {investments.length === 0 && (
                <p className="text-sm text-gray-500">
                  Belum ada data investasi.
                </p>
              )}
            </section>

            <section className={cardStyle}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Riwayat Transaksi</h2>

                <span className="text-sm text-gray-500">
                  {transactions.length} transaksi
                </span>
              </div>

              {transactions.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Belum ada transaksi pada periode ini.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="border-b bg-gray-50 text-gray-500">
                      <tr>
                        <th className="p-3">Tanggal</th>
                        <th className="p-3">Keterangan</th>
                        <th className="p-3">Kategori</th>
                        <th className="p-3">Dompet</th>
                        <th className="p-3">Jenis</th>
                        <th className="p-3 text-right">Jumlah</th>
                      </tr>
                    </thead>

                    <tbody>
                      {transactions.map((item) => (
                        <tr key={item.id} className="border-b last:border-0">
                          <td className="whitespace-nowrap p-3">
                            {item.transaction_date}
                          </td>

                          <td className="p-3">
                            {item.description || "-"}
                          </td>

                          <td className="p-3">{item.category || "-"}</td>

                          <td className="p-3">
                            {wallets.find(
                              (wallet) => wallet.id === item.wallet_id
                            )?.name || "-"}
                          </td>

                          <td className="p-3">
                            {item.type === "income"
                              ? "Pemasukan"
                              : item.type === "expense"
                                ? "Pengeluaran"
                                : "Transfer"}
                          </td>

                          <td
                            className={`whitespace-nowrap p-3 text-right font-semibold ${
                              item.type === "income"
                                ? "text-green-600"
                                : item.type === "expense"
                                  ? "text-red-600"
                                  : "text-gray-700"
                            }`}
                          >
                            {item.type === "income"
                              ? "+"
                              : item.type === "expense"
                                ? "-"
                                : ""}

                            {formatRupiah(Number(item.amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <p className="text-xs text-gray-400">
              Periode laporan: {startDate} sampai {endDate}. Data investasi
              menampilkan seluruh portofolio saat ini dan tidak dibatasi
              periode transaksi.
            </p>
          </>
        )}
      </div>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          main {
            padding: 0 !important;
            background: white !important;
          }

          button {
            display: none !important;
          }

          section,
          div {
            break-inside: avoid;
          }
        }
      `}</style>
    </main>
  );
}
