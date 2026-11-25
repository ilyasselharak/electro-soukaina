import { getTranslations } from "next-intl/server";
import { Breadcrumbs } from "./breadcrumbs";
import { RichText } from "@/components/shared/rich-text";
import { getPage } from "@/lib/convex-server";
import { getBaseUrl } from "@/lib/seo";
import { loc } from "@/lib/format";

export type ContentKey = "about" | "faq" | "delivery" | "returns" | "privacy" | "terms";

/**
 * Text written in Admin → Pages (addresses: about, faq, delivery, returns, privacy, terms).
 * Until then the page says so: no policy or promise is invented.
 */
export async function ContentPage({ locale, contentKey, path }: { locale: string; contentKey: ContentKey; path: string }) {
  const [t, base, page] = await Promise.all([getTranslations({ locale }), getBaseUrl(), getPage({ slug: contentKey })]);
  const title = (page && loc(page, "title", locale)) || t(`content.${contentKey}.title`);
  return (
    <div className="container-page py-6 sm:py-8">
      <Breadcrumbs items={[{ name: title, href: path }]} locale={locale} base={base} homeLabel={t("common.home")} />
      <article className="mx-auto mt-6 max-w-3xl">
        <h1 className="mb-6 text-3xl font-bold text-navy sm:text-4xl">{title}</h1>
        {page ? <RichText text={loc(page, "body", locale)} /> : <p className="rounded-2xl bg-secondary p-6">{t("content.soon")}</p>}
      </article>
    </div>
  );
}
