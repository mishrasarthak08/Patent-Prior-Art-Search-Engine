import type { Metadata } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import { AtelierProvider } from "@/components/motion/AtelierProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Patent Prior-Art Search Engine — Precision Patent Research & Evidence Ledger",
  description:
    "Atomic claim decomposition, hybrid lexical and dense prior-art retrieval, and verbatim substring evidence claim charts.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-[#F6F1E7] text-[#161412] selection:bg-[#D98B14]/25 font-sans">
        <AtelierProvider>{children}</AtelierProvider>
      </body>
    </html>
  );
}
