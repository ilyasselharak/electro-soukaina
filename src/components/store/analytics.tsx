"use client";

import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { count } from "@/lib/track";

export type Integrations = { ga4Id?: string; gtmId?: string; metaPixelId?: string };

/** Page counters and, if connected in Admin → SEO, the external tags. */
export function StoreAnalytics({ ga4Id, gtmId, metaPixelId }: Integrations) {
  const pathname = usePathname();
  useEffect(() => {
    const path = pathname.replace(/^\/(fr|ar)(?=\/|$)/, "") || "/";
    // Order pages hold a personal link: counted without their address.
    count("page", /^\/(order-confirmation|track-order|account|checkout)/.test(path) ? path.split("/")[1] : path);
    if (path.startsWith("/category/")) count("category_view", path.split("/")[2]);
    try {
      if (!sessionStorage.getItem("es-v")) {
        sessionStorage.setItem("es-v", "1");
        count("visit");
        const host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "direct";
        if (host !== location.hostname.replace(/^www\./, "")) count("source", new URLSearchParams(location.search).get("utm_source") ?? host);
      }
    } catch { /* private mode */ }
  }, [pathname]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('a[href*="wa.me/"], a[href*="whatsapp.com/"]')) {
        count("whatsapp");
        try { window.gtag?.("event", "whatsapp_click"); window.fbq?.("track", "Contact"); } catch { /* ignored */ }
      }
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  const tag = gtmId ?? ga4Id;
  return (
    <>
      {tag && (
        <>
          <Script id="tag-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('consent','default',{ad_user_data:'denied',ad_personalization:'denied'});${gtmId ? "dataLayer.push({'gtm.start':Date.now(),event:'gtm.js'});gtag('js',new Date());" : `gtag('js',new Date());gtag('config',${JSON.stringify(tag)},{page_location:location.origin+location.pathname});`}`}</Script>
          <Script src={gtmId ? `https://www.googletagmanager.com/gtm.js?id=${gtmId}` : `https://www.googletagmanager.com/gtag/js?id=${ga4Id}`} strategy="afterInteractive" />
        </>
      )}
      {metaPixelId && <Script id="meta-pixel" strategy="lazyOnload">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('set','autoConfig',false,${JSON.stringify(metaPixelId)});fbq('init',${JSON.stringify(metaPixelId)});fbq('track','PageView');`}</Script>}
    </>
  );
}
