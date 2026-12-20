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
    fetch("/api/categories/list", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setCategories(Array.isArray(data) ? data : []))
      .catch(() => setCategories([]));

    fetch("/api/products/popular", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setPopularProducts(Array.isArray(data) ? data : []))
      .catch(() => setPopularProducts([]));

    fetch("/api/products/latest", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setLatestProducts(Array.isArray(data) ? data : []))
      .catch(() => setLatestProducts([]));

    fetch("/api/products/featured", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setFeaturedProducts(Array.isArray(data) ? data : []))
      .catch(() => setFeaturedProducts([]))
      .finally(() => setFeaturedLoading(false));

    fetch("/api/partner/featured", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setFeaturedPartners(Array.isArray(data) ? data : []))
      .catch(() => setFeaturedPartners([]));
  }, []);

  const boostedIds = useMemo(
    () => new Set(featuredProducts.map((item) => item.id)),
    [featuredProducts]
  );

  // 0 boost -> 3 secours | 1 boost -> 1 boost + 2 secours | 2 boosts -> 2 boosts + 1 secours | 3+ boosts -> tous les boosts
  const productsToShow = useMemo(() => {
    if (featuredLoading) return [];
    if (featuredProducts.length >= 3) {
      return featuredProducts;
    }
    const neededFallbackCount = Math.max(0, 3 - featuredProducts.length);
    return [
      ...featuredProducts,
      ...DEMO_FALLBACK_SLIDES.slice(0, neededFallbackCount),
    ];
  }, [featuredLoading, featuredProducts]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(productsToShow.length / CARDS_PER_PAGE)),
    [productsToShow.length]
  );

  const safePageIndex = totalPages > 0 ? carouselIndex % totalPages : 0;

  const visibleSlides = useMemo(() => {
    if (productsToShow.length === 0) return [];
    const startIndex = safePageIndex * CARDS_PER_PAGE;
    const chunk = productsToShow.slice(startIndex, startIndex + CARDS_PER_PAGE);

    if (productsToShow.length > CARDS_PER_PAGE && chunk.length < CARDS_PER_PAGE) {
      const needed = CARDS_PER_PAGE - chunk.length;
      return [...chunk, ...productsToShow.slice(0, needed)];
    }

    return chunk;
  }, [productsToShow, safePageIndex]);

  const gridColsClass =
    visibleSlides.length === 2
      ? "md:grid-cols-2"
      : visibleSlides.length >= 4
        ? "md:grid-cols-2 lg:grid-cols-4"
        : "md:grid-cols-3";

  const partnersToShow =
    featuredPartners.length > 0 ? featuredPartners : demoFeaturedPartners;

  const prioritizedLatestProducts = useMemo(() => {
    if (boostedIds.size === 0) return latestProducts;
    const boostedMatches = featuredProducts.filter(
      (fp) => !latestProducts.some((lp) => lp.id === fp.id)
    );
    const merged = [...boostedMatches, ...latestProducts];
    return [...merged].sort((a, b) => {
      const aBoosted = boostedIds.has(a.id) ? 1 : 0;
      const bBoosted = boostedIds.has(b.id) ? 1 : 0;
      return bBoosted - aBoosted;
    });
  }, [latestProducts, featuredProducts, boostedIds]);

  const prioritizedPopularProducts = useMemo(() => {
    if (boostedIds.size === 0) return popularProducts;
    const boostedMatches = featuredProducts.filter(
      (fp) => !popularProducts.some((pp) => pp.id === fp.id)
    );
    const merged = [...boostedMatches, ...popularProducts];
    return [...merged].sort((a, b) => {
      const aBoosted = boostedIds.has(a.id) ? 1 : 0;
      const bBoosted = boostedIds.has(b.id) ? 1 : 0;
      return bBoosted - aBoosted;
    });
  }, [popularProducts, featuredProducts, boostedIds]);

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);

  useEffect(() => {
    if (isPaused || isDraggingRef.current || productsToShow.length === 0 || totalPages <= 1) {
      return;
    }

    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % totalPages);
    }, 4500);

    return () => clearInterval(interval);
  }, [isPaused, productsToShow.length, totalPages]);

  useEffect(() => {
    if (carouselIndex >= totalPages) {
      setCarouselIndex(0);
    }
  }, [carouselIndex, totalPages]);

  useEffect(() => {
    if (featuredProducts.length > 0) {
      setCarouselIndex(0);
    }
  }, [featuredProducts.length]);

  const goToNext = () => {
    if (productsToShow.length === 0 || totalPages <= 1) return;
    setCarouselIndex((prev) => (prev + 1) % totalPages);
  };

  const goToPrev = () => {
    if (productsToShow.length === 0 || totalPages <= 1) return;
    setCarouselIndex((prev) => (prev === 0 ? totalPages - 1 : prev - 1));
  };

  const handleStart = (clientX: number) => {
    isDraggingRef.current = true;
    startXRef.current = clientX;
    currentXRef.current = clientX;
    setIsPaused(true);
  };

  const handleMove = (clientX: number) => {
    if (!isDraggingRef.current) return;
    currentXRef.current = clientX;
  };

  const handleEnd = () => {
    if (!isDraggingRef.current) return;
    const delta = currentXRef.current - startXRef.current;
    const threshold = 50;

    if (delta > threshold) goToPrev();
    else if (delta < -threshold) goToNext();

    isDraggingRef.current = false;
    setIsPaused(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    handleStart(e.touches[0].clientX);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    handleMove(e.touches[0].clientX);
  };

  const handleTouchEnd = () => handleEnd();

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    handleStart(e.clientX);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    handleMove(e.clientX);
  };

  const handleMouseUp = () => handleEnd();

  const handleMouseLeave = () => {
    if (isDraggingRef.current) handleEnd();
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

      {/* 1. ACCROCHE ÉLÉGANTE + RECHERCHE + CONNEXION/INSCRIPTION */}
      {session ? (
        <HomeConnected userName={session.user?.name || ""} />
      ) : (
        <BuyerIntro />
      )}

      {/* 2. VITRINE BOOSTÉE MULTI-CADRES (3 GRANDS CADRES CÔTE À CÔTE + ROTATION AUTO) */}
      <Container>
        {featuredLoading ? (
          <section className="relative w-full mt-2 mb-12">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[0, 1, 2].map((skeleton) => (
                <div
                  key={skeleton}
                  className="aspect-[4/5] rounded-2xl overflow-hidden shadow-sm bg-neutral-200/80 dark:bg-neutral-900 animate-pulse border border-gray-200/80 dark:border-white/10"
                />
              ))}
            </div>
          </section>
        ) : (
          visibleSlides.length > 0 && (
            <section
              aria-label="Sélection à la une"
              className="relative w-full mt-2 mb-12 rounded-3xl border border-gray-200/80 dark:border-white/10 bg-white/95 dark:bg-[#0F0F10] p-4 sm:p-6 shadow-sm"
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => {
                handleMouseLeave();
                if (!isDraggingRef.current) setIsPaused(false);
              }}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-medium bg-neutral-900 text-white dark:bg-white dark:text-black">
                    Sélection à la une
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-400 text-black shadow-sm">
                    Boosté
                  </span>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={goToPrev}
                      aria-label="Page précédente"
                      className="h-9 w-9 rounded-full border border-gray-200 dark:border-white/15 flex items-center justify-center text-gray-800 dark:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition"
                    >
                      ‹
                    </button>
                    <button
                      type="button"
                      onClick={goToNext}
                      aria-label="Page suivante"
                      className="h-9 w-9 rounded-full border border-gray-200 dark:border-white/15 flex items-center justify-center text-gray-800 dark:text-white hover:bg-gray-100 dark:hover:bg-white/10 transition"
                    >
                      ›
                    </button>
                  </div>
                )}
              </div>

              <div
                className={`flex md:grid ${gridColsClass} gap-4 sm:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory pb-2 md:pb-0 cursor-grab active:cursor-grabbing`}
              >
                {visibleSlides.map((slide, idx) => {
                  const globalIndex = safePageIndex * CARDS_PER_PAGE + idx;
                  const slideIsBoosted = boostedIds.has(slide.id);
                  const slideHref = slide.isDemoFallback
                    ? `/${locale}/search`
                    : `/${locale}/product/${slide.id}`;
                  const imgSrc = getProductImage(
                    slide,
                    globalIndex,
                    FALLBACK_SLIDE_IMAGES[globalIndex % FALLBACK_SLIDE_IMAGES.length]
                  );

                  return (
                    <Link
                      key={`${slide.id}-${safePageIndex}-${idx}`}
                      href={slideHref}
                      draggable={false}
                      className="group min-w-[85%] sm:min-w-[62%] md:min-w-0 snap-start rounded-2xl overflow-hidden border border-gray-200/80 dark:border-white/10 bg-neutral-50 dark:bg-neutral-950 flex flex-col shadow-sm hover:shadow-md transition"
                    >
                      <div className="relative aspect-[4/5] w-full overflow-hidden bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center p-4 sm:p-5">
                        <img
                          src={imgSrc}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-20"
                        />
                        <img
                          src={imgSrc}
                          alt={slide.name}
                          draggable={false}
                          className="relative z-10 max-h-full max-w-full object-contain transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                        {slideIsBoosted && (
                          <span className="absolute top-3 left-3 z-20 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-400 text-black shadow-sm">
                            Boosté
                          </span>
                        )}
                      </div>

                      <div className="p-4 bg-white dark:bg-[#141416] border-t border-gray-100 dark:border-white/5 flex flex-col gap-2 flex-1 justify-between">
                        <div>
                          <h2 className="text-sm sm:text-base font-semibold text-gray-900 dark:text-white line-clamp-1">
                            {slide.name}
                          </h2>
                          {slide.description && (
                            <p className="text-xs text-gray-500 dark:text-neutral-400 mt-0.5 line-clamp-1">
                              {slide.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          {typeof slide.prix_locaplux === "number" ? (
                            <span className="text-sm font-bold text-gray-900 dark:text-white">
                              {slide.prix_locaplux} €
                            </span>
                          ) : (
                            <span />
                          )}
                          <span className="text-xs font-medium text-gray-700 dark:text-neutral-200 group-hover:translate-x-0.5 transition-transform">
                            Découvrir →
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex justify-center mt-4 space-x-2.5">
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      aria-label={`Page ${i + 1}`}
                      onClick={() => setCarouselIndex(i)}
                      className={`relative h-2 rounded-full overflow-hidden transition-all ${
                        i === safePageIndex
                          ? "w-8 bg-black dark:bg-white"
                          : "w-2 bg-gray-300 dark:bg-gray-700"
                      }`}
                    >
                      {i === safePageIndex && (
                        <span
                          className="absolute left-0 top-0 h-full bg-white/80 dark:bg-black/70"
                          style={{
                            width: "100%",
                            animation: isPaused ? "none" : "progressFill 4.5s linear",
                          }}
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>
          )
        )}

        {/* 3. MAISONS & COMMERÇANTS PARTENAIRES (STATIQUE SI PEU NOMBREUX, RUBAN INFINI DÈS 7+) */}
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

      {/* 4. CATÉGORIES */}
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

      {/* 5. NOUVEAUTÉS */}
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
            const isBoosted = boostedIds.has(p.id);

            return (
              <Link
                key={p.id}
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
                  <div className="relative mb-3 overflow-hidden rounded-xl bg-gray-100 dark:bg-[#1F1F22] aspect-[4/3]">
                    <img
                      src={getProductImage(p, index, "/placeholder.jpg")}
                      alt={p.name}
                      className="w-full h-full object-contain group-hover:scale-105 transition duration-300"
                    />
                    {isBoosted && (
                      <span className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Boosté
                      </span>
                    )}
                    {isLastPiece && (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Pièce unique
                      </span>
                    )}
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

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
          {prioritizedPopularProducts.slice(0, 10).map((p, index) => {
            const isLastPiece = typeof p.stock === "number" && p.stock === 1;
            const isBoosted = boostedIds.has(p.id);

            return (
              <Link
                key={p.id}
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
                  <div className="relative mb-3 overflow-hidden rounded-xl bg-gray-100 dark:bg-[#1F1F22] aspect-[4/3]">
                    <img
                      src={getProductImage(p, index, "/placeholder.jpg")}
                      alt={p.name}
                      className="w-full h-full object-contain group-hover:scale-105 transition duration-300"
                    />
                    {isBoosted && (
                      <span className="absolute top-2 right-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Boosté
                      </span>
                    )}
                    {isLastPiece && (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-400 text-black shadow-sm">
                        Pièce unique
                      </span>
                    )}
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

      {/* 8. ENCART PARTENAIRES PROFESSIONNELS (CIBLE DE #espace-partenaire) */}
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