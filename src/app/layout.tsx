import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Supplier KYS & Product Matching Platform",
  description: "Internal dashboard for supplier KYS intake and product matching.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
