import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const description = "Every finance internship from five public trackers in one place, with a free application tracker. No account needed.";

export const metadata: Metadata = {
  metadataBase: new URL("https://intern-desk-open.vercel.app"),
  title: "Intern Desk",
  description,
  openGraph: { title: "Intern Desk", description, type: "website", siteName: "Intern Desk" },
  twitter: { card: "summary_large_image", title: "Intern Desk", description },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${poppins.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
