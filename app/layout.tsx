import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "LLM-Last-Day_Luzern", description: "Your AI chat workspace" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
