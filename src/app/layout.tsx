import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "KOALA — 100% In-Browser Cold Emailing for Indian Startups",
  description:
    "Static, zero-backend, fact-grounded cold outreach to Indian startup founders.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta
          httpEquiv="Content-Security-Policy"
          content="default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; worker-src 'self' blob:;"
        />
      </head>
      <body className="min-h-screen antialiased">
        <div className="border-b-2 border-black bg-[#fde047] px-4 py-2 text-center text-xs font-bold uppercase tracking-wider">
          100% In-Browser & Draft-Only: Your CV, facts, and drafts never leave your device.
        </div>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
