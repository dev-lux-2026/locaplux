"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import BuyerIntro from "@/components/BuyerIntro";
import HomeConnected from "@/components/HomeConnected";
import { useState, useEffect, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { usePartnerQuickAction } from "@/lib/partnerQuickAction";
import { useAdminQuickAction } from "@/lib/adminQuickAction";
import Container from "@/components/Container";
import SectionTitle from "@/components/SectionTitle";
import {
  getVisitorLocation,
  VISITOR_LOCATION_EVENT,
} from "@/lib/visitorLocation";

interface Category {
  id: string;
  name: string;
  image?: string;
}

interface Product {
  id: string;
  slug?: string;
  name: string;
  description?: string;
  images?: string[];
  prix_locaplux?: number;
  stock?: number;
  isDemoFallback?: boolean;
}

interface Partner {
  id: string;
  slug?: string | null;
  publicName: string;
  company?: string | null;
  avatar?: string | null;
}

const FALLBACK_SLIDE_IMAGES = [
  "/images/slide1.JPG",
  "/images/slide2.JPG",
  "/images/slide3.JPG",
];

const DEMO_FALLBACK_SLIDES: Product[] = [
  {
    id: "demo-1",
    slug: "demo-1",
    name: "Produit Démo 1",
    description: "Description de test pour vérifier le carrousel.",
    images: ["/images/slide1.JPG"],
    isDemoFallback: true,
  },
  {
    id: "demo-2",
    slug: "demo-2",
    name: "Produit Démo 2",
    description: "Encore un produit de test.",
    images: ["/images/slide2.JPG"],
    isDemoFallback: true,
  },
  {
    id: "demo-3",
    slug: "demo-3",
    name: "Produit Démo 3",
    description: "Troisième produit pour tester le défilement.",
    images: ["/images/slide3.JPG"],
    isDemoFallback: true,
  },
];

function getProductImage(
  product: Product,
  index: number,
  fallbackImage = "/placeholder.jpg"
): string {
  const firstImage = Array.isArray(product.images) ? product.images[0] : "";
  if (typeof firstImage === "string" && firstImage.trim().length > 0) {
    return firstImage;
  }
  return fallbackImage || FALLBACK_SLIDE_IMAGES[index % FALLBACK_SLIDE_IMAGES.length];
}

const CARDS_PER_PAGE = 3;

export default function HomePageClient({
  onboardingIncomplete,
}: {
  onboardingIncomplete: boolean;
}) {
  const { data: session, status } = useSession();
  const partnerRole = (session?.user as { role?: string } | undefined)?.role;
  const t = useTranslations("Home");
  const params = useParams();
  const locale = String(params?.locale || "fr");
  const partnerQuickAction = usePartnerQuickAction(locale);
  const adminQuickAction = useAdminQuickAction(locale);

  const [isPaused, setIsPaused] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [popularProducts, setPopularProducts] = useState<Product[]>([]);
  const [latestProducts, setLatestProducts] = useState<Product[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);
  const [featuredPartners, setFeaturedPartners] = useState<Partner[]>([]);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [landscapeMap, setLandscapeMap] = useState<Record<string, boolean>>({});
  const [visitorZoneLabel, setVisitorZoneLabel] = useState<string | null>(null);

  useEffect(() => {
    const syncZone = () => {
      const loc = getVisitorLocation();
      if (!loc || (!loc.city && !loc.country && !loc.postal)) {
        setVisitorZoneLabel(null);
        return;
      }
      const parts = [loc.postal, loc.city, loc.country].filter(Boolean);
      setVisitorZoneLabel(parts.join(" • "));
    };
    syncZone();
    window.addEventListener(VISITOR_LOCATION_EVENT, syncZone);
    return () => window.removeEventListener(VISITOR_LOCATION_EVENT, syncZone);
  }, []);

  const demoFeaturedPartners: Partner[] = [
    {
      id: "p1",
      slug: "partner-demo-1",
      publicName: "Partenaire Démo 1",
      avatar: null,
    },
    {
      id: "p2",
      slug: "partner-demo-2",
      publicName: "Partenaire Démo 2",
      avatar: null,
    },
    {
      id: "p3",
      slug: "partner-demo-3",
      publicName: "Partenaire Démo 3",
      avatar: null,
    },
  ];

  useEffect(() => {
    const buildZoneQs = () => {
      const loc = getVisitorLocation();
      const qs = new URLSearchParams();
      if (loc?.country) qs.set("country", loc.country);
      if (loc?.postal) qs.set("postal", loc.postal);
      if (loc?.city) qs.set("city", loc.city);
      if (typeof loc?.lat === "number") qs.set("lat", String(loc.lat));
      if (typeof loc?.lng === "number") qs.set("lng", String(loc.lng));
      if (typeof loc?.radiusKm === "number" && loc.radiusKm > 0) {
        qs.set("radius", String(loc.radiusKm));
      } else {
        qs.set("unlimitedRadius", "1");
      }
      if (loc?.country || (typeof loc?.lat === "number" && typeof loc?.lng === "number")) {
        qs.set("strictZone", "1");
      }
      const s = qs.toString();
      return s ? `?${s}` : "";
    };

    const loadCatalogSections = () => {
      const zq = buildZoneQs();
      fetch(`/api/categories/list${zq}`, { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => setCategories(Array.isArray(data) ? data : []))
        .catch(() => setCategories([]));

      fetch(`/api/products/popular${zq}`, { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => setPopularProducts(Array.isArray(data) ? data : []))
        .catch(() => setPopularProducts([]));

      fetch(`/api/products/latest${zq}`, { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => setLatestProducts(Array.isArray(data) ? data : []))
        .catch(() => setLatestProducts([]));
    };

    loadCatalogSections();
    window.addEventListener(VISITOR_LOCATION_EVENT, loadCatalogSections);

    const loadFeatured = () => {
      const loc = getVisitorLocation();
      const qs = new URLSearchParams();
      if (loc?.country) qs.set("country", loc.country);
      if (typeof loc?.lat === "number") qs.set("lat", String(loc.lat));
      if (typeof loc?.lng === "number") qs.set("lng", String(loc.lng));
      if (typeof loc?.radiusKm === "number" && loc.radiusKm > 0) {
        qs.set("radius", String(loc.radiusKm));
      } else {
        qs.set("unlimitedRadius", "1");
      }
      if (loc?.country || (typeof loc?.lat === "number" && typeof loc?.lng === "number")) {
        qs.set("strictZone", "1");
      }

      const url = qs.toString()
        ? `/api/products/featured?${qs.toString()}`
        : "/api/products/featured";

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6000);
      fetch(url, { cache: "no-store", signal: controller.signal })
        .then((res) => res.json())
        .then((data) => setFeaturedProducts(Array.isArray(data) ? data : []))
        .catch(() => setFeaturedProducts([]))
        .finally(() => { clearTimeout(timeoutId); setFeaturedLoading(false); });
    };

    loadFeatured();
    window.addEventListener(VISITOR_LOCATION_EVENT, loadFeatured);
    return () => { window.removeEventListener(VISITOR_LOCATION_EVENT, loadFeatured); window.removeEventListener(VISITOR_LOCATION_EVENT, loadCatalogSections); };
  }, []);

  useEffect(() => {
    fetch("/api/partner/featured", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setFeaturedPartners(Array.isArray(data) ? data : []))
      .catch(() => setFeaturedPartners([]));
  }, []);

  const boostedIds = useMemo(
    () => new Set(featuredProducts.map((item) => item.id)),
    [featuredProducts]
  );

  const productsToShow = useMemo(() => {
    if (featuredLoading) return [];
    if (featuredProducts.length >= CARDS_PER_PAGE) return featuredProducts;
    const existingIds = new Set(featuredProducts.map((p) => p.id));
    const fillers = DEMO_FALLBACK_SLIDES.filter((d) => !existingIds.has(d.id));
    return [...featuredProducts, ...fillers].slice(0, CARDS_PER_PAGE);
  }, [featuredLoading, featuredProducts]);

  const totalSlides = productsToShow.length;
  // Défilement actif uniquement si > 3 produits boostés réels
  const shouldScroll = featuredProducts.length > CARDS_PER_PAGE;
  const safeIndex = totalSlides > 0 ? carouselIndex % totalSlides : 0;

  const visibleSlides = useMemo(() => {
    if (totalSlides === 0) return [];
    if (!shouldScroll) {
      return productsToShow.slice(0, CARDS_PER_PAGE).map((product, idx) => ({
        product,
        globalIndex: idx,
      }));
    }
    return Array.from({ length: CARDS_PER_PAGE }, (_, idx) => {
      const globalIndex = (safeIndex + idx) % totalSlides;
      return {
        product: productsToShow[globalIndex],
        globalIndex,
      };
    });
  }, [productsToShow, safeIndex, totalSlides, shouldScroll]);

  const gridColsClass = "grid-cols-1 md:grid-cols-3";

  const partnersToShow =
    featuredPartners.length > 0 ? featuredPartners : demoFeaturedPartners;

  const prioritizedLatestProducts = useMemo(() => {
    return latestProducts;
  }, [latestProducts]);

  const prioritizedPopularProducts = useMemo(() => {
    if (popularProducts.length === 0 || latestProducts.length === 0) {
      return popularProducts;
    }

    const latestIds = new Set(latestProducts.slice(0, 6).map((p) => p.id));
    const deduped = popularProducts.filter((p) => !latestIds.has(p.id));

    if (deduped.length === 0) {
      return [];
    }

    if (deduped.length < 3) {
      const seen = new Set(deduped.map((p) => p.id));
      const filler = popularProducts.filter((p) => !seen.has(p.id));
      return [...deduped, ...filler];
    }

    return deduped;
  }, [popularProducts, latestProducts]);

  const draggedRef = useRef(false);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!shouldScroll || isPaused || totalSlides <= 1) return;

    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % totalSlides);
    }, 3600);

    return () => clearInterval(interval);
  }, [shouldScroll, isPaused, totalSlides]);

const goToNext = () => {
    if (!shouldScroll || totalSlides <= 1) return;
    setCarouselIndex((prev) => (prev + 1) % totalSlides);
  };

  const goToPrev = () => {
    if (!shouldScroll || totalSlides <= 1) return;
    setCarouselIndex((prev) => (prev === 0 ? totalSlides - 1 : prev - 1));
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!shouldScroll) return;
    draggedRef.current = false;
    startXRef.current = e.clientX;
    currentXRef.current = e.clientX;
    setIsPaused(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!shouldScroll || startXRef.current === 0) return;
    currentXRef.current = e.clientX;
    if (Math.abs(currentXRef.current - startXRef.current) > 8) {
      draggedRef.current = true;
    }
  };

  const handleMouseUp = () => {
    if (!shouldScroll || startXRef.current === 0) return;
    const delta = currentXRef.current - startXRef.current;
    if (delta > 50) goToPrev();
    else if (delta < -50) goToNext();
    startXRef.current = 0;
    currentXRef.current = 0;
    setIsPaused(false);
  };

  const handleMouseLeave = () => {
    startXRef.current = 0;
    currentXRef.current = 0;
    setIsPaused(false);
  };

  const handleImageLoad = (
    key: string,
    e: React.SyntheticEvent<HTMLImageElement>
  ) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight) return;
    const isLandscape = naturalWidth / naturalHeight > 1.25;
    setLandscapeMap((prev) =>
      prev[key] === isLandscape ? prev : { ...prev, [key]: isLandscape }
    );
  };

  if (status === "loading") return null;

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B0B0C] text-gray-900 dark:text-[#D1D1D6] transition-colors scroll-smooth">
      {onboardingIncomplete && (
        <div className="bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border-b border-amber-200 dark:border-amber-800/50 px-4 py-2.5 text-center text-xs sm:text-sm">
          {t("profileIncomplete")}
          <Link
            href={`/${locale}/account/onboarding/address`}
            className="underline font-medium ml-1"
          >
            {t("completeNow")}
          </Link>
        </div>
      )}

      {/* 1. ACCROCHE Ã‰LÃ‰GANTE + RECHERCHE + CONNEXION/INSCRIPTION */}
      {session ? (
        <HomeConnected userName={session.user?.name || ""} />
      ) : (
        <BuyerIntro />
      )}

      {/* 2. VITRINE BOOSTÃ‰E â€” PLEIN CADRE SANS BORD, ADAPTATIF PC & MOBILE */}
      <Container>
        {featuredLoading ? (
          <section className="relative w-full -mt-1 mb-10 rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/40 dark:bg-white/[0.02] p-2 sm:p-2.5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-200/80 dark:bg-neutral-900 animate-pulse"
                />
              ))}
            </div>
          </section>
        ) : (
          visibleSlides.length > 0 && (
            <section
              aria-label="Sélection à la une"
              className="relative w-full -mt-1 mb-10 rounded-3xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/40 dark:bg-white/[0.02] p-2 sm:p-2.5"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={handleMouseLeave}
              onTouchStart={() => setIsPaused(true)}
              onTouchEnd={() => setIsPaused(false)}
            >


              {/* Mobile : défilement tactile natif fluide */}
              <div
                ref={mobileTrackRef}
                className="flex md:hidden gap-3 overflow-x-auto snap-x snap-mandatory pb-1 [-webkit-overflow-scrolling:touch]"
              >
                {productsToShow.map((slide, idx) => {
                  const slideHref = slide.isDemoFallback
                    ? `/${locale}/search`
                    : `/${locale}/product/${slide.id}`;
                  const imgSrc = getProductImage(
                    slide,
                    idx,
                    FALLBACK_SLIDE_IMAGES[idx % FALLBACK_SLIDE_IMAGES.length]
                  );
                  const imgKey = `${slide.id}-${idx}`;
                  const isLandscape = Boolean(landscapeMap[imgKey]);

                  return (
                    <Link
                      key={imgKey}
                      href={slideHref}
                      className="group relative shrink-0 w-[86%] sm:w-[68%] snap-start aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-100 dark:bg-[#141417] shadow-md"
                    >
                      {isLandscape && (
                        <img
                          src={imgSrc}
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-45"
                        />
                      )}
                      <img
                        src={imgSrc}
                        alt={slide.name}
                        onLoad={(e) => handleImageLoad(imgKey, e)}
                        className={`relative z-10 w-full h-full ${
                          isLandscape ? "object-contain" : "object-cover object-center"
                        }`}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-30 flex items-baseline justify-between gap-3 text-white">
                        <h2 className="text-base font-semibold tracking-tight truncate drop-shadow">
                          {slide.name}
                        </h2>
                        {typeof slide.prix_locaplux === "number" && (
                          <span className="text-sm font-bold shrink-0 drop-shadow">
                            {slide.prix_locaplux} €
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>

              {/* Desktop : grille 3 cadres sans bordure, transition fluide 1 par 1 */}
              <div
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                className={`hidden md:grid ${gridColsClass} gap-4 ${
                  shouldScroll ? "cursor-grab active:cursor-grabbing select-none" : ""
                }`}
              >
                {visibleSlides.map(({ product: slide, globalIndex }, idx) => {
                  const slideHref = slide.isDemoFallback
                    ? `/${locale}/search`
                    : `/${locale}/product/${slide.id}`;
                  const imgSrc = getProductImage(
                    slide,
                    globalIndex,
                    FALLBACK_SLIDE_IMAGES[globalIndex % FALLBACK_SLIDE_IMAGES.length]
                  );
                  const imgKey = `${slide.id}-${globalIndex}`;
                  const isLandscape = Boolean(landscapeMap[imgKey]);

                  return (
                    <Link
                      key={shouldScroll ? `${slide.id}-${safeIndex}-${idx}` : slide.id}
                      href={slideHref}
                      draggable={false}
                      onClick={(e) => {
                        if (draggedRef.current) {
                          e.preventDefault();
                          draggedRef.current = false;
                        }
                      }}
                      className="group relative aspect-[4/5] rounded-2xl overflow-hidden bg-neutral-100 dark:bg-[#141417] shadow-md hover:shadow-xl transition-all duration-700 ease-out"
                    >
                      {isLandscape && (
                        <img
                          src={imgSrc}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-2xl scale-125 opacity-45"
                        />
                      )}

                      <img
                        src={imgSrc}
                        alt={slide.name}
                        draggable={false}
                        onLoad={(e) => handleImageLoad(imgKey, e)}
                        className={`relative z-10 w-full h-full transition-transform duration-700 ease-out group-hover:scale-105 ${
                          isLandscape ? "object-contain" : "object-cover object-center"
                        }`}
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-28 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      <div className="pointer-events-none absolute inset-x-4 bottom-4 z-30 flex items-baseline justify-between gap-3 text-white">
                        <h2 className="text-base lg:text-lg font-semibold tracking-tight truncate drop-shadow">
                          {slide.name}
                        </h2>
                        {typeof slide.prix_locaplux === "number" && (
                          <span className="text-sm lg:text-base font-bold shrink-0 drop-shadow">
                            {slide.prix_locaplux} €
                          </span>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>

              {shouldScroll && (
                <div className="hidden md:flex items-center justify-center gap-3 mt-4">
                  <button
                    type="button"
                    onClick={goToPrev}
                    aria-label="Précédent"
                    className="h-7 w-7 rounded-full border border-neutral-300/80 dark:border-white/15 flex items-center justify-center text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 transition"
                  >
                    ‹
                  </button>

                  <div className="flex items-center gap-2">
                    {productsToShow.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Slide ${i + 1}`}
                        onClick={() => setCarouselIndex(i)}
                        className={`relative h-2 rounded-full overflow-hidden transition-all duration-500 ${
                          i === safeIndex
                            ? "w-7 bg-black dark:bg-white"
                            : "w-2 bg-gray-300 dark:bg-gray-700"
                        }`}
                      >
                        {i === safeIndex && (
                          <span
                            className="absolute left-0 top-0 h-full bg-white/80 dark:bg-black/70"
                            style={{
                              width: "100%",
                              animation: isPaused ? "none" : "progressFill 3.6s linear",
                            }}
                          />
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={goToNext}
                    aria-label="Suivant"
                    className="h-7 w-7 rounded-full border border-neutral-300/80 dark:border-white/15 flex items-center justify-center text-sm text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-white/10 transition"
                  >
                    ›
                  </button>
                </div>
              )}
              <div data-sponsor-frame-tooltip className="mt-2 flex items-center justify-end px-1">
                <div className="relative group/sponsor inline-flex items-center">
                  <button
                    type="button"
                    aria-describedby="sponsor-tooltip-desc"
                    className="text-[11px] font-medium tracking-wide text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200 transition-colors cursor-help"
                  >
                    Sponsorisé
                  </button>
                  <div
                    id="sponsor-tooltip-desc"
                    role="tooltip"
                    className="pointer-events-none opacity-0 translate-y-1 group-hover/sponsor:opacity-100 group-focus-within/sponsor:opacity-100 group-hover/sponsor:translate-y-0 transition-all duration-150 absolute bottom-full right-0 mb-2 z-40 w-72 rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-neutral-900 px-3 py-2 text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-200 shadow-lg"
                  >
                    Mise en avant payée par un vendeur professionnel. Cet emplacement n&apos;altère ni le prix ni les conditions de vente.
                  </div>
                </div>
              </div>
            </section>
          )
        )}

        {/* 3. MAISONS & COMMERÃ‡ANTS PARTENAIRES */}
        <section className="mb-12">
          <div className="flex items-center justify-between mb-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              Maisons & commerçants partenaires
            </p>
            <Link
              href={`/${locale}/search`}
              className="text-xs font-medium text-gray-700 dark:text-gray-300 hover:underline"
            >
              Tout voir →
            </Link>
          </div>

          {partnersToShow.length < 7 ? (
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-6 sm:gap-8">
              {partnersToShow.map((p) => {
                const label = p.publicName || p.company || "Partenaire Locaplux";
                const initial = label.trim().charAt(0).toUpperCase() || "P";

                return (
                  <Link
                    key={p.id}
                    href={`/${locale}/partner/${p.id}`}
                    className="flex flex-col items-center group w-24"
                  >
                    {p.avatar ? (
                      <img
                        src={p.avatar}
                        alt={label}
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover shadow-sm border border-gray-200 dark:border-white/15 group-hover:scale-105 transition"
                      />
                    ) : (
                      <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center bg-[#1A3A5F] text-white text-lg font-semibold shadow-sm border border-white/15 group-hover:scale-105 transition">
                        {initial}
                      </div>
                    )}
                    <p className="text-xs mt-2.5 text-gray-700 dark:text-gray-300 text-center font-medium w-full truncate">
                      {label}
                    </p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="relative overflow-hidden py-1 [mask-image:linear-gradient(to_right,transparent,black_4%,black_96%,transparent)]">
              <div className="flex w-max gap-8 animate-partner-marquee hover:[animation-play-state:paused]">
                {[...partnersToShow, ...partnersToShow].map((p, index) => {
                  const label = p.publicName || p.company || "Partenaire Locaplux";
                  const initial = label.trim().charAt(0).toUpperCase() || "P";

                  return (
                    <Link
                      key={`${p.id}-${index}`}
                      href={`/${locale}/partner/${p.id}`}
                      className="flex flex-col items-center group w-24 shrink-0"
                    >
                      {p.avatar ? (
                        <img
                          src={p.avatar}
                          alt={label}
                          className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover shadow-sm border border-gray-200 dark:border-white/15 group-hover:scale-105 transition"
                        />
                      ) : (
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center bg-[#1A3A5F] text-white text-lg font-semibold shadow-sm border border-white/15 group-hover:scale-105 transition">
                          {initial}
                        </div>
                      )}
                      <p className="text-xs mt-2.5 text-gray-700 dark:text-gray-300 text-center font-medium w-full truncate">
                        {label}
                      </p>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </Container>

      {/* 4. CATÃ‰GORIES */}
      <Container>
        <div className="flex items-baseline justify-between">
          <SectionTitle>{t("categories")}</SectionTitle>
          <Link
            href={`/${locale}/categories`}
            className="text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white transition"
          >
            Toutes les catégories →
          </Link>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-3.5">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/${locale}/categories/${cat.id}`}
              className="
                flex flex-col items-center p-3 rounded-xl
                bg-gray-50/70 dark:bg-[#141417]
                border border-gray-200/80 dark:border-white/10
                hover:shadow-md hover:-translate-y-0.5 hover:bg-white dark:hover:bg-white/5
                transition cursor-pointer
              "
            >
              <img
                src={cat.image || "/placeholder.jpg"}
                alt={cat.name}
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain rounded-lg"
              />

              <p className="text-xs mt-2 text-gray-700 dark:text-gray-300 text-center font-medium line-clamp-2">
                {cat.name}
              </p>
            </Link>
          ))}
        </div>
      </Container>

      {/* 5. NOUVEAUTÃ‰S */}
      <Container>
        <div className="flex items-baseline justify-between mt-4">
          <SectionTitle>{t("newProducts")}</SectionTitle>
          <Link
            href={`/${locale}/search`}
            className="text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white transition"
          >
            Voir tout →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {prioritizedLatestProducts.slice(0, 10).map((p, index) => {
            const isLastPiece = typeof p.stock === "number" && p.stock === 1;


            return (
              <Link
                key={`latest-${p.id}-${index}`}
                href={`/${locale}/product/${p.id}`}
                className="
                  group flex flex-col justify-between
                  border border-gray-200/90 dark:border-white/10
                  rounded-2xl p-3.5
                  bg-white dark:bg-[#141417]
                  hover:shadow-lg hover:-translate-y-0.5 dark:hover:bg-white/[0.04]
                  transition cursor-pointer
                "
              >
                <div>
                  <div className="relative mb-3 overflow-hidden rounded-xl bg-gray-100 dark:bg-[#1F1F22] aspect-square">
                    <img
                      src={getProductImage(p, index, "/placeholder.jpg")}
                      alt={p.name}
                      className="w-full h-full object-contain p-2 group-hover:scale-105 transition duration-300"
                    />
                    {isLastPiece ? (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Pièce unique
                      </span>
                    ) : null}
                  </div>

                  <p className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">
                    {p.name}
                  </p>

                  {p.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                      {p.description}
                    </p>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-center justify-between">
                  <span className="text-gray-950 dark:text-white font-semibold text-sm">
                    {p.prix_locaplux} €
                  </span>
                  <span className="text-[11px] text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white transition">
                    Voir →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </Container>

      {/* 6. PRODUITS POPULAIRES */}
      <Container>
        <div className="flex items-baseline justify-between mt-4">
          <SectionTitle>{t("popularProducts")}</SectionTitle>
          <Link
            href={`/${locale}/search`}
            className="text-xs font-medium text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white transition"
          >
            Explorer le catalogue →
          </Link>
        </div>

        {prioritizedPopularProducts.length === 0 && popularProducts.length > 0 ? (
          <div className="mt-4 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.03] px-5 py-4 flex items-center justify-between gap-4">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Les articles populaires de votre zone figurent déjà dans les nouveautés.
            </p>
            <Link
              href={`/${locale}/search`}
              className="shrink-0 text-sm font-medium text-gray-900 dark:text-white underline underline-offset-4"
            >
              Explorer le catalogue ?
            </Link>
          </div>
        ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {prioritizedPopularProducts.slice(0, 10).map((p, index) => {
            const isLastPiece = typeof p.stock === "number" && p.stock === 1;


            return (
              <Link
                key={`popular-${p.id}-${index}`}
                href={`/${locale}/product/${p.id}`}
                className="
                  group flex flex-col justify-between
                  border border-gray-200/90 dark:border-white/10
                  rounded-2xl p-3.5
                  bg-white dark:bg-[#141417]
                  hover:shadow-lg hover:-translate-y-0.5 dark:hover:bg-white/[0.04]
                  transition cursor-pointer
                "
              >
                <div>
                  <div className="relative mb-3 overflow-hidden rounded-xl bg-gray-100 dark:bg-[#1F1F22] aspect-square">
                    <img
                      src={getProductImage(p, index, "/placeholder.jpg")}
                      alt={p.name}
                      className="w-full h-full object-contain p-2 group-hover:scale-105 transition duration-300"
                    />
                    {isLastPiece ? (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Pièce unique
                      </span>
                    ) : null}
                  </div>

                  <p className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">
                    {p.name}
                  </p>

                  {p.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                      {p.description}
                    </p>
                  )}
                </div>

                <div className="mt-3 pt-2.5 border-t border-gray-100 dark:border-white/5 flex items-center justify-between">
                  <span className="text-gray-950 dark:text-white font-semibold text-sm">
                    {p.prix_locaplux} €
                  </span>
                  <span className="text-[11px] text-gray-400 group-hover:text-gray-900 dark:group-hover:text-white transition">
                    Voir →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
        )}
      </Container>

      {/* 7. GARANTIES ACHETEURS */}
      <Container>
        <section className="py-14">
          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("advSecurityTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-1.5 text-sm leading-relaxed">
                {t("advSecurityText")}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("advLocalTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-1.5 text-sm leading-relaxed">
                {t("advLocalText")}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                {t("advSupportTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-1.5 text-sm leading-relaxed">
                {t("advSupportText")}
              </p>
            </div>
          </div>
        </section>
      </Container>

      {/* 8. ENCART PARTENAIRES PROFESSIONNELS */}
      <Container>
        <section
          id="espace-partenaire"
          className="scroll-mt-10 mb-14 rounded-2xl bg-gradient-to-r from-[#0F1218] via-[#151B26] to-[#1A293D] text-white border border-white/10 shadow-xl p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6"
        >
          <div className="max-w-2xl">
            <span className="inline-block text-xs font-semibold uppercase tracking-widest text-[#D4AF37]">
              Espace Commerçants & Professionnels
            </span>
            <h2 className="text-2xl md:text-3xl font-semibold text-white mt-1.5">
              {t("partnerTitle")}
            </h2>
            <p className="mt-2 text-sm md:text-base text-neutral-300 leading-relaxed">
              Libérez de l’espace pour vos nouvelles collections et valorisez
              vos fins de série, modèles d’exposition et pièces uniques auprès
              d’une clientèle exigeante.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={`/${locale}/partner`}
              className="px-6 py-3 rounded-full bg-white text-black text-sm font-semibold hover:bg-neutral-200 transition shadow-sm"
            >
              Découvrir l’offre partenaires
            </Link>
            {partnerRole === "partner" ? (
              <Link
                href={partnerQuickAction.path}
                className="px-6 py-3 rounded-full border border-white/30 text-white text-sm font-medium hover:bg-white/10 transition"
              >
                {partnerQuickAction.label}
              </Link>
            ) : partnerRole === "admin" ? (
              <Link
                href={adminQuickAction.path}
                className="px-6 py-3 rounded-full border border-white/30 text-white text-sm font-medium hover:bg-white/10 transition"
              >
                {adminQuickAction.label}
              </Link>
            ) : (
              <Link
                href={`/${locale}/register/partner`}
                className="px-6 py-3 rounded-full border border-white/30 text-white text-sm font-medium hover:bg-white/10 transition"
              >
                Devenir partenaire
              </Link>
            )}
          </div>
        </section>
      </Container>

      <style jsx global>{`
        @keyframes progressFill {
          from {
            width: 0%;
          }
          to {
            width: 100%;
          }
        }

        @keyframes partnerMarquee {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }

        .animate-partner-marquee {
          animation: partnerMarquee 32s linear infinite;
        }
      `}</style>
    </div>
  );
}

