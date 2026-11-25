import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { ArrowRight, Quote } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";
import { Link } from "@/i18n/navigation";
import { DynamicIcon } from "@/components/shared/category-icon";
import { SectionHeader } from "../section-header";
import { ProductRail } from "../product-grid";
import type { ProductCardData } from "../product-card";
import { Price } from "../price";
import { NewsletterForm } from "../newsletter-form";
import { HeroCarousel } from "./hero-carousel";
import { loc } from "@/lib/format";

type Sections = FunctionReturnType<typeof api.homepage.getPublic>;
type Section = Sections[number];
type Of<T extends Section["type"]> = Extract<Section, { type: T }>;

export async function HomeSection({ section, locale, now, showcase }: { section: Section; locale: string; now: number; showcase: ProductCardData[] }) {
  const t = await getTranslations({ locale });
  const title = loc(section, "title", locale);
  const subtitle = loc(section, "subtitle", locale);

  switch (section.type) {
    case "hero": {
      const s = section as Of<"hero">;
      if (!s.banners.length) {
        return (
          <section className="relative overflow-hidden bg-navy text-white">
            {/* Blue floor the products stand on. */}
            <div className="absolute inset-y-0 end-0 hidden w-[46%] bg-primary [clip-path:polygon(22%_0,100%_0,100%_100%,0_100%)] rtl:[clip-path:polygon(0_0,78%_0,100%_100%,0_100%)] lg:block" aria-hidden />
            <div className="container-page relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_1.05fr] lg:py-20">
              <div className="max-w-xl">
                <h1 className="text-[2.15rem] font-bold leading-[1.08] tracking-[-0.03em] sm:text-5xl lg:text-[3.5rem] rtl:tracking-normal rtl:leading-[1.25]">{t("home.heroTitle")}</h1>
                <p className="mt-5 text-base leading-relaxed text-white/75 sm:text-lg">{t("home.heroText")}</p>
                <div className="mt-8 flex flex-wrap gap-3">
                  <Link href="/products" className="inline-flex h-13 items-center gap-2 rounded-full bg-primary px-7 font-semibold transition hover:brightness-110 lg:bg-white lg:text-navy">
                    {t("home.shopNow")} <ArrowRight className="rtl-flip size-4" />
                  </Link>
                  <Link href="/offers" className="inline-flex h-13 items-center rounded-full border border-white/25 px-7 font-semibold transition hover:bg-white/10">{t("home.seeOffers")}</Link>
                </div>
              </div>
              {showcase.length > 0 && (
                <ul className="grid grid-cols-3 items-end gap-3 sm:gap-4">
                  {showcase.map((p, n) => (
                    <li key={p._id} className={n === 1 ? "lg:-translate-y-8" : ""}>
                      <Link href={`/product/${p.slug}`} className="group block overflow-hidden rounded-3xl bg-white p-3 text-navy shadow-[0_30px_60px_-25px_rgb(0_0_0/0.55)] transition duration-300 hover:-translate-y-1.5 sm:p-4">
                        <span className="relative block aspect-[3/4]"><Image src={p.image!.url} alt={locale === "ar" ? p.nameAr : p.nameFr} fill priority={n < 2} sizes="(min-width:1024px) 210px, 30vw" className="object-contain" /></span>
                        <span className="mt-2 line-clamp-2 min-h-[2.6em] text-[11px] font-medium leading-snug sm:text-[13px]">{locale === "ar" ? p.nameAr : p.nameFr}</span>
                        <span className="mt-1 block"><Price price={p.price} oldPrice={p.oldPrice} locale={locale} size="sm" /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        );
      }
      return (
        <section className="container-page pt-4 sm:pt-6">
          <h1 className="sr-only">{t("meta.defaultTitle")}</h1>
          <HeroCarousel
            banners={s.banners.map((b) => ({
              _id: b._id,
              title: loc(b, "title", locale),
              subtitle: loc(b, "subtitle", locale),
              cta: loc(b, "cta", locale),
              link: b.link,
              image: b.image,
              mobileImage: b.mobileImage,
              theme: b.theme,
            }))}
          />
        </section>
      );
    }

    case "categories": {
      const s = section as Of<"categories">;
      if (!s.categories.length) return null;
      return (
        <section className="container-page">
          <SectionHeader title={title || t("common.categories")} subtitle={subtitle} href="/products" linkLabel={t("common.viewAll")} />
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
            {s.categories.map((c) => (
              <li key={c._id}>
                <Link href={`/category/${c.slug}`} className="group flex h-full items-center gap-3 rounded-2xl bg-secondary p-3 transition duration-300 hover:bg-navy sm:gap-4 sm:p-4">
                  <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-white text-primary sm:size-14">
                    {c.image ? <Image src={c.image.url} alt="" fill sizes="56px" className="object-contain p-1.5" /> : <DynamicIcon name={c.icon} className="size-6 sm:size-7" />}
                  </span>
                  <span className="text-[13px] font-semibold leading-tight text-navy transition-colors group-hover:text-white sm:text-[15px]">{locale === "ar" ? c.nameAr : c.nameFr}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "best_sellers":
    case "new_arrivals":
    case "offers":
    case "featured_products": {
      const s = section as Of<"best_sellers">;
      if (!s.products.length) return null;
      const href = section.type === "offers" ? "/offers" : section.type === "new_arrivals" ? "/products?sort=newest" : "/products?sort=popular";
      return (
        <section className={section.type === "offers" ? "bg-secondary/70 py-12 sm:py-16" : "container-page"}>
          <div className={section.type === "offers" ? "container-page" : ""}>
            <SectionHeader title={title} subtitle={subtitle} href={href} linkLabel={t("common.viewAll")} />
            <ProductRail products={s.products} now={now} />
          </div>
        </section>
      );
    }

    case "promo_banners": {
      const s = section as Of<"promo_banners">;
      if (!s.banners.length) return null;
      return (
        <section className="container-page">
          {title && <SectionHeader title={title} subtitle={subtitle} />}
          <div className={`grid gap-4 ${s.banners.length > 1 ? "md:grid-cols-2" : ""} ${s.banners.length > 2 ? "lg:grid-cols-3" : ""}`}>
            {s.banners.map((b) => {
              const bTitle = loc(b, "title", locale);
              const inner = (
                <div className="group relative aspect-[16/9] overflow-hidden rounded-2xl bg-navy">
                  {b.image && (
                    <Image
                      src={b.image.url}
                      alt={b.image.alt || bTitle}
                      fill
                      sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                  {(bTitle || loc(b, "subtitle", locale)) && (
                    <div className={`absolute inset-0 flex flex-col justify-end p-5 sm:p-7 ${b.theme === "dark" ? "bg-gradient-to-t from-navy/80 to-transparent text-white" : "text-navy"}`}>
                      {bTitle && <h3 className="text-lg font-bold sm:text-2xl">{bTitle}</h3>}
                      {loc(b, "subtitle", locale) && <p className="mt-1 text-sm opacity-90">{loc(b, "subtitle", locale)}</p>}
                      {loc(b, "cta", locale) && (
                        <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 group-hover:underline">
                          {loc(b, "cta", locale)} <ArrowRight className="rtl-flip size-4" />
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
              return b.link ? (
                /^https?:\/\//.test(b.link) ? (
                  <a key={b._id} href={b.link}>{inner}</a>
                ) : (
                  <Link key={b._id} href={b.link}>{inner}</Link>
                )
              ) : (
                <div key={b._id}>{inner}</div>
              );
            })}
          </div>
        </section>
      );
    }

    case "brands": {
      const s = section as Of<"brands">;
      if (!s.brands.length) return null;
      return (
        <section className="container-page">
          <SectionHeader title={title || t("common.brands")} subtitle={subtitle} href="/brands" linkLabel={t("common.viewAll")} />
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {s.brands.map((b) => (
              <li key={b._id}>
                <Link
                  href={`/brand/${b.slug}`}
                  className="group grid h-20 place-items-center rounded-2xl border border-border/70 bg-white px-4 transition hover:border-primary/30 hover:shadow-md sm:h-24"
                >
                  {b.logo ? (
                    <span className="relative block h-10 w-full sm:h-12">
                      <Image src={b.logo.url} alt={b.name} fill sizes="160px" className="object-contain opacity-80 grayscale transition group-hover:opacity-100 group-hover:grayscale-0" />
                    </span>
                  ) : (
                    <span className="text-base font-extrabold tracking-tight text-navy/70 group-hover:text-primary sm:text-lg">{b.name}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "why_us": {
      const s = section as Extract<Section, { items: unknown }>;
      if (!s.items.length) return null;
      return (
        <section className="container-page">
          <SectionHeader title={title} subtitle={subtitle} />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {s.items.map((it, i) => (
              <li key={i} className="rounded-2xl border border-border/70 bg-white p-6">
                <span className="grid size-12 place-items-center rounded-xl bg-primary/10 text-primary">
                  <DynamicIcon name={it.icon} className="size-6" />
                </span>
                <h3 className="mt-4 font-bold text-navy">{loc(it, "title", locale)}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{loc(it, "text", locale)}</p>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "testimonials": {
      const s = section as Extract<Section, { items: unknown }>;
      if (!s.items.length) return null;
      return (
        <section className="container-page">
          <SectionHeader title={title} subtitle={subtitle} />
          <ul className="grid gap-4 md:grid-cols-3">
            {s.items.map((it, i) => (
              <li key={i} className="flex flex-col rounded-2xl bg-secondary/70 p-6">
                <Quote className="rtl-flip size-7 text-primary/40" aria-hidden />
                <blockquote className="mt-3 flex-1 text-[15px] leading-relaxed text-foreground/90">{loc(it, "text", locale)}</blockquote>
                <p className="mt-4 text-sm font-semibold text-navy">
                  {it.author}
                  {it.city && <span className="font-normal text-muted-foreground"> · {it.city}</span>}
                </p>
              </li>
            ))}
          </ul>
        </section>
      );
    }

    case "newsletter":
      return (
        <section className="container-page">
          <div className="relative overflow-hidden rounded-3xl bg-navy px-6 py-12 sm:px-12">
            <div className="pointer-events-none absolute -end-20 -top-20 size-72 rounded-full bg-primary/40 blur-3xl" />
            <div className="relative flex flex-col items-start gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-2xl font-bold text-white sm:text-3xl">{title || t("newsletter.title")}</h2>
                <p className="mt-2 text-white/70">{subtitle || t("newsletter.text")}</p>
              </div>
              <NewsletterForm dark />
            </div>
          </div>
        </section>
      );
    default:
      return null;
  }
}
