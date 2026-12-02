import type { Metadata } from "next";
import { Roboto, Roboto_Condensed, Roboto_Mono } from "next/font/google";
import { DEFAULT_OG_DESCRIPTION, DEFAULT_OG_IMAGE, DEFAULT_OG_TITLE, publicSiteUrl } from "@/lib/og/defaults";
import { Toaster } from "@/components/ui/sonner";
import { NO_FLASH_SCRIPT } from "@/lib/theme/no-flash-script";
import "./globals.css";

const roboto = Roboto({
  // 900 = Roboto Black, the FFSA brand deck's mandated display weight.
  weight: ["300", "400", "500", "700", "900"],
  subsets: ["latin"],
  variable: "--font-roboto",
});
// Editorial-light redesign display + label faces.
const robotoCondensed = Roboto_Condensed({
  weight: ["400", "700", "900"],
  subsets: ["latin"],
  variable: "--font-roboto-condensed",
});
const robotoMono = Roboto_Mono({
  weight: ["400", "500", "700"],
  subsets: ["latin"],
  variable: "--font-roboto-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL(publicSiteUrl()),
  title: {
    default: DEFAULT_OG_TITLE,
    template: "%s · FFSA Hub",
  },
  description: DEFAULT_OG_DESCRIPTION,
  applicationName: "FFSA Hub",
  openGraph: {
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    siteName: "FFSA Hub",
    type: "website",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_OG_TITLE,
    description: DEFAULT_OG_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // suppressHydrationWarning: the script below adds the `dark` class to
    // <html> before React hydrates, so the server and client class lists
    // legitimately differ on this one element.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${roboto.variable} ${robotoCondensed.variable} ${robotoMono.variable}`}
    >
      <head>
        {/* Light / Dark, applied before first paint on every page. */}
        <script dangerouslySetInnerHTML={{ __html: NO_FLASH_SCRIPT }} />
      </head>
      <body className={roboto.className}>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
