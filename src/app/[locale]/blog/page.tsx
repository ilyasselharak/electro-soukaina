import type { Metadata } from "next";
import Image from "next/image";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getPosts } from "@/lib/convex-server";
import { buildMetadata } from "@/lib/seo";
import { loc } from "@/lib/format";
import type { AppLocale } from "@/lib/site";

export const revalidate = 300;
type Props = { params: Promise<{ locale: AppLocale }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const [t, posts] = await Promise.all([getTranslations({ locale, namespace: "blog" }), getPosts({})]);
  return buildMetadata({ locale, path: "/blog", title: t("title"), noindex: posts.length === 0 });
}

export default async function Blog({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  const [t, posts] = await Promise.all([getTranslations({ locale, namespace: "blog" }), getPosts({})]);
  return (
    <div className="container-page py-10">
      <h1 className="text-3xl font-bold text-navy sm:text-4xl">{t("title")}</h1>
      {posts.length === 0 ? <p className="mt-6 text-muted-foreground">{t("empty")}</p> : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{posts.map((p) => (
          <li key={p.slug}><Link href={`/blog/${p.slug}`} className="group block overflow-hidden rounded-2xl border bg-white">{p.image && <span className="relative block aspect-video"><Image src={p.image.url} alt={p.image.alt ?? ""} fill sizes="(min-width:1024px) 33vw, 100vw" className="object-cover" /></span>}<span className="block p-5"><span className="block text-lg font-bold text-navy group-hover:text-primary">{loc(p, "title", locale)}</span><span className="mt-2 line-clamp-3 block text-sm text-muted-foreground">{loc(p, "excerpt", locale)}</span></span></Link></li>
        ))}</ul>
      )}
    </div>
  );
}
