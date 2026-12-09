"use client";

import { useTranslations } from "next-intl";
import { useSession } from "next-auth/react";
import BuyerIntro from "@/components/BuyerIntro";
import HomeConnected from "@/components/HomeConnected";
import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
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
}

interface Partner {
  id: string;
  slug?: string | null;
  publicName: string;
  company?: string | null;
  avatar?: string | null;
}

export default function HomePageClient({
  onboardingIncomplete,
}: {
  onboardingIncomplete: boolean;
}) {
  const { data: session, status } = useSession();
  const t = useTranslations("Home");
  const params = useParams();
  const locale = String(params?.locale || "fr");

  const [isPaused, setIsPaused] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [popularProducts, setPopularProducts] = useState<Product[]>([]);
  const [latestProducts, setLatestProducts] = useState<Product[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [featuredPartners, setFeaturedPartners] = useState<Partner[]>([]);
  const [carouselIndex, setCarouselIndex] = useState(0);

  const demoFeaturedProducts: Product[] = [
    {
      id: "demo-1",
      slug: "demo-1",
      name: "Produit Démo 1",
      description: "Description de test pour vérifier le carrousel.",
      images: ["/images/slide1.JPG"],
    },
    {
      id: "demo-2",
      slug: "demo-2",
      name: "Produit Démo 2",
      description: "Encore un produit de test.",
      images: ["/images/slide2.JPG"],
    },
    {
      id: "demo-3",
      slug: "demo-3",
      name: "Produit Démo 3",
      description: "Troisième produit pour tester le défilement.",
      images: ["/images/slide3.JPG"],
    },
  ];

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
    fetch("/api/categories/list")
      .then((res) => res.json())
      .then((data) => setCategories(Array.isArray(data) ? data : []))
      .catch(() => setCategories([]));

    fetch("/api/products/popular")
      .then((res) => res.json())
      .then((data) => setPopularProducts(Array.isArray(data) ? data : []))
      .catch(() => setPopularProducts([]));

    fetch("/api/products/latest")
      .then((res) => res.json())
      .then((data) => setLatestProducts(Array.isArray(data) ? data : []))
      .catch(() => setLatestProducts([]));

    fetch("/api/products/featured")
      .then((res) => res.json())
      .then((data) => setFeaturedProducts(Array.isArray(data) ? data : []))
      .catch(() => setFeaturedProducts([]));

    fetch("/api/partner/featured")
      .then((res) => res.json())
      .then((data) => setFeaturedPartners(Array.isArray(data) ? data : []))
      .catch(() => setFeaturedPartners([]));
  }, []);

  const productsToShow =
    featuredProducts.length > 0 ? featuredProducts : demoFeaturedProducts;
  const partnersToShow =
    featuredPartners.length > 0 ? featuredPartners : demoFeaturedPartners;

  const isDraggingRef = useRef(false);
  const startXRef = useRef(0);
  const currentXRef = useRef(0);

  useEffect(() => {
    if (isPaused || isDraggingRef.current || productsToShow.length === 0) return;

    const interval = setInterval(() => {
      setCarouselIndex((prev) => (prev + 1) % productsToShow.length);
    }, 4000);

    return () => clearInterval(interval);
  }, [isPaused, productsToShow.length]);

  useEffect(() => {
    if (carouselIndex >= productsToShow.length) {
      setCarouselIndex(0);
    }
  }, [carouselIndex, productsToShow.length]);

  const goToNext = () => {
    setCarouselIndex((prev) => (prev + 1) % productsToShow.length);
  };

  const goToPrev = () => {
    setCarouselIndex((prev) =>
      prev === 0 ? productsToShow.length - 1 : prev - 1
    );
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

  const currentSlide = productsToShow[carouselIndex] || productsToShow[0];

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B0B0C] text-gray-900 dark:text-[#D1D1D6] transition-colors">
      {onboardingIncomplete && (
        <div className="bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 border-b border-amber-200 dark:border-amber-800/50 px-4 py-3 text-center text-sm">
          {t("profileIncomplete")}
          <Link
            href={`/${locale}/account/onboarding/address`}
            className="underline font-medium ml-1"
          >
            {t("completeNow")}
          </Link>
        </div>
      )}

      {session ? (
        <HomeConnected userName={session.user?.name || ""} />
      ) : (
        <BuyerIntro />
      )}

      {/* HERO ÉPURÉ ORIENTÉ ACHETEUR */}
      <Container>
        <section className="relative mt-8 mb-14 rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B0B0C] via-[#121418] to-[#1A2A3A] p-8 md:p-12 shadow-xl border border-white/10">
          <div className="max-w-3xl">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-neutral-200 border border-white/15 mb-4">
              Fins de collection • Modèles d’exposition • Pièces uniques
            </span>

            <h1 className="text-3xl md:text-5xl font-semibold text-white leading-tight tracking-tight">
              {t("heroTitle")}
            </h1>

            <p className="mt-4 text-neutral-300 text-base md:text-lg max-w-2xl leading-relaxed">
              {t("heroSubtitle")}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <Link
                href={`/${locale}/search`}
                className="inline-block px-6 py-3 rounded-xl bg-white text-black font-medium hover:bg-neutral-200 transition shadow-sm"
              >
                {t("exploreProducts")}
              </Link>

              <Link
                href={`/${locale}/categories`}
                className="inline-block px-5 py-3 rounded-xl bg-white/10 text-white font-medium hover:bg-white/20 border border-white/15 transition"
              >
                {t("categories")}
              </Link>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs md:text-sm text-neutral-300">
            <div>
              <p className="font-semibold text-white">Pièces rares & uniques</p>
              <p className="text-neutral-400 mt-0.5">
                Derniers exemplaires et modèles d’exposition vérifiés.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Commerçants pros</p>
              <p className="text-neutral-400 mt-0.5">
                Stocks mis de côté pour faire place aux nouvelles collections.
              </p>
            </div>
            <div>
              <p className="font-semibold text-white">Achat local & clair</p>
              <p className="text-neutral-400 mt-0.5">
                Retrait sur place ou livraison calculée avec transparence.
              </p>
            </div>
          </div>
        </section>
      </Container>

      {/* CARROUSEL VEDETTE & PARTENAIRES */}
      <Container>
        {currentSlide && (
          <section
            className="relative w-full mt-4 mb-12"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => {
              if (!isDraggingRef.current) setIsPaused(false);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            <div className="relative h-[300px] sm:h-[420px] md:h-[500px] rounded-2xl overflow-hidden shadow-xl bg-black cursor-grab active:cursor-grabbing border border-gray-200/10 dark:border-white/10">
              <Link
                href={`/${locale}/product/${currentSlide.id}`}
                className="block w-full h-full"
              >
                <img
                  src={currentSlide.images?.[0] || "/images/slide1.JPG"}
                  alt={currentSlide.name}
                  className="w-full h-full object-cover transition-all duration-700 ease-in-out scale-[1.02]"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />

                <div className="absolute bottom-6 left-6 right-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-white">
                  <div>
                    <h2 className="text-2xl md:text-4xl font-semibold drop-shadow-lg">
                      {currentSlide.name}
                    </h2>
                    {currentSlide.description && (
                      <p className="text-sm md:text-base text-neutral-200 mt-1 max-w-xl">
                        {currentSlide.description.slice(0, 100)}
                        {currentSlide.description.length > 100 ? "..." : ""}
                      </p>
                    )}
                  </div>

                  {typeof currentSlide.prix_locaplux === "number" && (
                    <span className="inline-block self-start sm:self-auto px-4 py-2 rounded-xl bg-white/95 text-black font-semibold text-sm md:text-base shadow">
                      {currentSlide.prix_locaplux} €
                    </span>
                  )}
                </div>
              </Link>
            </div>

            <div className="flex justify-center mt-4 space-x-3">
              {productsToShow.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setCarouselIndex(i)}
                  className={`relative h-2.5 rounded-full overflow-hidden transition-all ${
                    i === carouselIndex
                      ? "w-10 bg-black dark:bg-white"
                      : "w-2.5 bg-gray-300 dark:bg-gray-600"
                  }`}
                >
                  {i === carouselIndex && (
                    <span
                      className="absolute left-0 top-0 h-full bg-white/80 dark:bg-black/70"
                      style={{
                        width: "100%",
                        animation: isPaused ? "none" : "progressFill 4s linear",
                      }}
                    />
                  )}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={goToPrev}
              aria-label="Slide précédent"
              className="hidden md:flex items-center justify-center w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-md transition absolute top-1/2 -translate-y-1/2 left-4 z-20"
            >
              ‹
            </button>

            <button
              type="button"
              onClick={goToNext}
              aria-label="Slide suivant"
              className="hidden md:flex items-center justify-center w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white backdrop-blur-md transition absolute top-1/2 -translate-y-1/2 right-4 z-20"
            >
              ›
            </button>
          </section>
        )}

        <section className="mt-6 mb-12 py-4 overflow-hidden">
          <div className="flex space-x-6 animate-scroll pause-on-hover">
            {partnersToShow.map((p) => {
              const label = p.publicName || p.company || "Partenaire Locaplux";
              const initial = label.trim().charAt(0).toUpperCase() || "P";

              return (
                <Link
                  key={p.id}
                  href={`/${locale}/partner/${p.id}`}
                  className="flex flex-col items-center shrink-0 group"
                >
                  {p.avatar ? (
                    <img
                      src={p.avatar}
                      alt={label}
                      className="w-20 h-20 rounded-full object-cover shadow-md border border-gray-200 dark:border-white/20 group-hover:scale-105 transition"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-full flex items-center justify-center bg-[#1A3A5F] text-white text-xl font-semibold shadow-md border border-white/20 group-hover:scale-105 transition">
                      {initial}
                    </div>
                  )}
                  <p className="text-xs mt-2 text-gray-700 dark:text-gray-300 text-center max-w-[110px] truncate">
                    {label}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      </Container>

      {/* CATÉGORIES */}
      <Container>
        <SectionTitle>{t("categories")}</SectionTitle>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 gap-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/${locale}/categories/${cat.id}`}
              className="
                flex flex-col items-center p-3 rounded-xl
                bg-white dark:bg-[#18181A]
                border border-gray-200 dark:border-white/10
                hover:shadow-lg hover:-translate-y-1 dark:hover:bg-white/5
                transition cursor-pointer
              "
            >
              <img
                src={cat.image || "/placeholder.jpg"}
                alt={cat.name}
                className="w-16 h-16 object-cover rounded-lg"
              />

              <p className="text-xs mt-2 text-gray-700 dark:text-gray-300 text-center font-medium line-clamp-2">
                {cat.name}
              </p>
            </Link>
          ))}
        </div>
      </Container>

      {/* PRODUITS POPULAIRES */}
      <Container>
        <SectionTitle>{t("popularProducts")}</SectionTitle>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
          {popularProducts.map((p) => {
            const isLastPiece = typeof p.stock === "number" && p.stock === 1;

            return (
              <Link
                key={p.id}
                href={`/${locale}/product/${p.id}`}
                className="
                  group flex flex-col justify-between
                  border border-gray-200 dark:border-white/10
                  rounded-xl p-4 shadow-sm
                  bg-white dark:bg-[#18181A]
                  hover:shadow-xl hover:-translate-y-1 dark:hover:bg-white/5
                  transition cursor-pointer
                "
              >
                <div>
                  <div className="relative mb-3 overflow-hidden rounded-lg bg-gray-100 dark:bg-[#1F1F22]">
                    <img
                      src={p.images?.[0] || "/placeholder.jpg"}
                      alt={p.name}
                      className="w-full h-44 object-cover group-hover:scale-105 transition duration-300"
                    />
                    {isLastPiece && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/95 text-black shadow-sm">
                        Pièce unique
                      </span>
                    )}
                  </div>

                  <p className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">
                    {p.name}
                  </p>

                  {p.description && (
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                      {p.description}
                    </p>
                  )}
                </div>

                <p className="text-[#1A3A5F] dark:text-[#D4AF37] font-semibold mt-3 text-sm">
                  {p.prix_locaplux} €
                </p>
              </Link>
            );
          })}
        </div>
      </Container>

      {/* NOUVEAUTÉS */}
      <Container>
        <SectionTitle>{t("newProducts")}</SectionTitle>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
          {latestProducts.map((p) => {
            const isLastPiece = typeof p.stock === "number" && p.stock === 1;

            return (
              <Link
                key={p.id}
                href={`/${locale}/product/${p.id}`}
                className="
                  group flex flex-col justify-between
                  border border-gray-200 dark:border-white/10
                  rounded-xl p-4 shadow-sm
                  bg-white dark:bg-[#18181A]
                  hover:shadow-xl hover:-translate-y-1 dark:hover:bg-white/5
                  transition cursor-pointer
                "
              >
                <div>
                  <div className="relative mb-3 overflow-hidden rounded-lg bg-gray-100 dark:bg-[#1F1F22]">
                    <img
                      src={p.images?.[0] || "/placeholder.jpg"}
                      alt={p.name}
                      className="w-full h-44 object-cover group-hover:scale-105 transition duration-300"
                    />
                    {isLastPiece && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/95 text-black shadow-sm">
                        Pièce unique
                      </span>
                    )}
                  </div>

                  <p className="font-semibold text-gray-900 dark:text-white text-sm line-clamp-1">
                    {p.name}
                  </p>

                  {p.description && (
                    <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">
                      {p.description}
                    </p>
                  )}
                </div>

                <p className="text-[#1A3A5F] dark:text-[#D4AF37] font-semibold mt-3 text-sm">
                  {p.prix_locaplux} €
                </p>
              </Link>
            );
          })}
        </div>
      </Container>

      {/* ENGAGEMENTS ACHETEUR */}
      <Container>
        <section className="py-16">
          <div className="grid md:grid-cols-3 gap-8 text-center">
            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("advSecurityTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-2 text-sm leading-relaxed">
                {t("advSecurityText")}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("advLocalTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-2 text-sm leading-relaxed">
                {t("advLocalText")}
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {t("advSupportTitle")}
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400 mt-2 text-sm leading-relaxed">
                {t("advSupportText")}
              </p>
            </div>
          </div>
        </section>
      </Container>

      {/* PASSERELLE VERS LA PAGE EXPLICATIVE PARTENAIRES VENDEURS */}
      <Container>
        <section className="mb-14 rounded-2xl bg-neutral-100 dark:bg-[#18181A] border border-gray-200 dark:border-white/10 p-8 md:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <span className="inline-block text-xs font-semibold uppercase tracking-wider text-[#1A3A5F] dark:text-[#D4AF37]">
              Espace Commerçants & Professionnels
            </span>
            <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white mt-1">
              {t("partnerTitle")}
            </h2>
            <p className="mt-2 text-sm md:text-base text-neutral-600 dark:text-neutral-400 leading-relaxed">
              {t("partnerSubtitle")} Découvrez comment libérer de l’espace pour
              vos nouvelles collections et valoriser vos fins de série, modèles
              d’exposition et pièces uniques.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={`/${locale}/partners`}
              className="px-5 py-3 rounded-xl bg-black dark:bg-white text-white dark:text-black text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition"
            >
              Découvrir l’offre vendeurs
            </Link>
            <Link
              href={`/${locale}/register/partner`}
              className="px-5 py-3 rounded-xl border border-gray-300 dark:border-white/20 text-gray-900 dark:text-white text-sm font-medium hover:bg-white/60 dark:hover:bg-white/5 transition"
            >
              {t("partnerCTA")}
            </Link>
          </div>
        </section>
      </Container>

      {/* PIED DE PAGE ACHETEUR (CONFORME EUROPE) */}
      <footer className="py-12 bg-gray-100 dark:bg-[#141417] border-t border-gray-200 dark:border-white/10 text-sm text-gray-600 dark:text-gray-400">
        <Container>
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <p className="text-center md:text-left">
              © {new Date().getFullYear()} Locaplux — {t("rights")}
            </p>

            <nav
              aria-label="Informations légales acheteurs"
              className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs md:text-sm"
            >
              <Link href={`/${locale}/legal/mentions`} className="hover:underline">
                Mentions légales
              </Link>
              <Link href={`/${locale}/legal/cgv`} className="hover:underline">
                CGV
              </Link>
              <Link href={`/${locale}/legal/terms`} className="hover:underline">
                Conditions d’utilisation
              </Link>
              <Link href={`/${locale}/legal/privacy`} className="hover:underline">
                Confidentialité (RGPD)
              </Link>
              <Link href={`/${locale}/legal/cookies`} className="hover:underline">
                Cookies
              </Link>
              <Link href={`/${locale}/legal/pricing`} className="hover:underline">
                Tarifs & transparence
              </Link>
            </nav>
          </div>
        </Container>
      </footer>

      <style jsx global>{`
        @keyframes progressFill {
          from {
            width: 0%;
          }
          to {
            width: 100%;
          }
        }

        .pause-on-hover:hover {
          animation-play-state: paused;
        }
      `}</style>
    </div>
  );
}