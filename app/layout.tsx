import type { Metadata } from "next";
import { Geist, Geist_Mono, Tiro_Bangla } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const tiroBangla = Tiro_Bangla({
  variable: "--font-bangla",
  subsets: ["bengali", "latin"],
  weight: ["400"],
});

export const metadata: Metadata = {
  title: "Hello Apply | Indian Visa Processing",
  description: "Easy, Accurate & Hassle-Free Indian Visa Processing",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${tiroBangla.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full flex flex-col font-[family-name:var(--font-bangla),var(--font-geist-sans),sans-serif]"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}