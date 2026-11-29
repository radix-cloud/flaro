import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AuthProvider } from "@/components/auth-provider";
import { PreferencesProvider } from "@/components/preferences-provider";
import { I18nProvider } from "@/components/i18n-provider";
import { CallProvider } from "@/components/call-provider";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: {
    default: "Flaro",
    template: "%s",
  },
  description: "Flaro — a social network with a feed, photos, videos and profiles.",
  applicationName: "Flaro",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black",
    title: "Flaro",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.className} h-full antialiased`}>
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#000000" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <meta name="apple-mobile-web-app-title" content="Flaro" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var p=JSON.parse(localStorage.getItem('flaro-settings')||'{}');var light=p&&p.theme==='light';document.documentElement.classList.toggle('light',!!light);if(light){var m=document.querySelector('meta[name=theme-color]');if(m){m.setAttribute('content','#ffffff');}}var l=localStorage.getItem('flaro-language');if(['en','ru','fr','de','ro'].indexOf(l)>=0){document.documentElement.lang=l;}}catch(e){}})();",
          }}
        />
      </head>
      <body className="min-h-dvh bg-background text-foreground">
        <AuthProvider>
          <PreferencesProvider>
            <I18nProvider>
              <CallProvider>
                <PwaRegister />
                {children}
              </CallProvider>
            </I18nProvider>
          </PreferencesProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
