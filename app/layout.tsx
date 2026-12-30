import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/index.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Atlas — Massachusetts data center site screening",
  description:
    "Screen any location in Massachusetts for data center suitability against grid, water, climate, land and community evidence, with sources and unresolved questions shown alongside every score.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f171f",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <a
          href="#site-inspector"
          className="hidden lg:block sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-[6px] focus:border focus:border-accent focus:bg-panel focus:px-3 focus:py-2 focus:text-fg"
        >
          Skip to site inspector
        </a>
        {children}
        <Toaster
          theme="dark"
          position="bottom-center"
          toastOptions={{
            style: {
              background: "#17212B",
              border: "1px solid #283541",
              color: "#F0F3F5",
              fontSize: "12px",
              borderRadius: "8px",
            },
          }}
        />
      </body>
    </html>
  );
}
