import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { RichText } from "@/components/shared/rich-text";
import { getPage } from "@/lib/convex-server";
import { buildMetadata, getBaseUrl, notFoundMetadata } from "@/lib/seo";
import { loc } from "@/lib/format";
import type { AppLocale } from "@/lib/site";

export const revalidate = 300;
type Props = { params: Promise<{ locale: AppLocale; slug: string }> };
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await getPage({ slug });
  if (!p) return notFoundMetadata(locale);
  return buildMetadata({ locale, path: `/p/${slug}`, title: loc(p.seo, "title", locale) || loc(p, "title", locale), description: loc(p.seo, "description", locale) || undefined, noindex: p.seo?.noindex });
}

export default async function Page({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const [p, t, base] = await Promise.all([getPage({ slug }), getTranslations({ locale }), getBaseUrl()]);
  if (!p) notFound();
  const title = loc(p, "title", locale);
  return (
    <div className="container-page py-6 sm:py-8">
      <Breadcrumbs items={[{ name: title, href: `/p/${slug}` }]} locale={locale} base={base} homeLabel={t("common.home")} />
      <article className="mx-auto mt-6 max-w-3xl"><h1 className="mb-6 text-3xl font-bold text-navy sm:text-4xl">{title}</h1><RichText text={loc(p, "body", locale)} /></article>
    </div>
  );
}
