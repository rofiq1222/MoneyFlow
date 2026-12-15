
import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "MoneyFlow - Personal Finance Tracker",
    template: "%s | MoneyFlow",
  },
  description:
    "MoneyFlow membantu mengelola keuangan pribadi, memantau pemasukan, pengeluaran, anggaran, tabungan, dan investasi dalam satu aplikasi.",
  applicationName: "MoneyFlow",
  keywords: [
    "MoneyFlow",
    "Personal Finance Tracker",
    "Keuangan Pribadi",
    "Anggaran",
    "Pengeluaran",
    "Investasi",
  ],
};

export default function RootLayout({
  children,
}: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
      </body>
    </html>
  );
}
