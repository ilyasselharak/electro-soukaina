import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { JsonLd } from "@/components/shared/json-ld";
import { RichText } from "@/components/shared/rich-text";
import { getPost } from "@/lib/convex-server";
import { buildMetadata, getBaseUrl, notFoundMetadata } from "@/lib/seo";
import { loc } from "@/lib/format";
import type { AppLocale } from "@/lib/site";

export const revalidate = 300;
type Props = { params: Promise<{ locale: AppLocale; slug: string }> };
export const generateStaticParams = async () => [];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, slug } = await params;
  const p = await getPost({ slug });
  if (!p) return notFoundMetadata(locale);
  return buildMetadata({ locale, path: `/blog/${slug}`, title: loc(p.seo, "title", locale) || loc(p, "title", locale), description: loc(p.seo, "description", locale) || loc(p, "excerpt", locale) || undefined, image: p.seo?.ogImage ?? p.image, type: "article", noindex: p.seo?.noindex });
}

export default async function Post({ params }: Props) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const [p, t, base] = await Promise.all([getPost({ slug }), getTranslations({ locale }), getBaseUrl()]);
  if (!p) notFound();
  const title = loc(p, "title", locale);
  return (
    <div className="container-page py-6 sm:py-8">
      <Breadcrumbs items={[{ name: t("blog.title"), href: "/blog" }, { name: title, href: `/blog/${slug}` }]} locale={locale} base={base} homeLabel={t("common.home")} />
      <article className="mx-auto mt-6 max-w-3xl">
        <h1 className="mb-6 text-3xl font-bold text-navy sm:text-4xl">{title}</h1>
        {p.image && <span className="relative mb-8 block aspect-video overflow-hidden rounded-3xl"><Image src={p.image.url} alt={p.image.alt ?? title} fill priority sizes="768px" className="object-cover" /></span>}
        <RichText text={loc(p, "body", locale)} />
      </article>
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Article", headline: title, image: p.image?.url, datePublished: new Date(p.publishedAt ?? p._creationTime).toISOString(), dateModified: new Date(p.updatedAt).toISOString(), inLanguage: locale, author: { "@id": `${base}/#organization` }, publisher: { "@id": `${base}/#organization` }, mainEntityOfPage: `${base}/${locale}/blog/${slug}` }} />
    </div>
  );
}
