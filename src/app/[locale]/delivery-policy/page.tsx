import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { buildMetadata } from "@/lib/seo";
import { getPage } from "@/lib/convex-server";
import { ContentPage } from "@/components/store/content-page";
import type { AppLocale } from "@/lib/site";

export const revalidate = 3600;

export async function generateMetadata({ params }: { params: Promise<{ locale: AppLocale }> }): Promise<Metadata> {
  const { locale } = await params;
  const [t, page] = await Promise.all([getTranslations({ locale, namespace: "content.delivery" }), getPage({ slug: "delivery" })]);
  return buildMetadata({ locale, path: "/delivery-policy", title: t("title"), description: page ? t("description") : undefined, noindex: !page });
}

export default async function Page({ params }: { params: Promise<{ locale: AppLocale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <ContentPage locale={locale} contentKey="delivery" path="/delivery-policy" />;
}
