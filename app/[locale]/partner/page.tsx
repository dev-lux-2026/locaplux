import Link from "next/link";
import Container from "@/components/Container";

export default async function PartnersLandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale = locale || "fr";

  const benefits = [
    {
      title: "Faire de la place pour les nouvelles collections",
      description:
        "Libérez vos rayons, vitrines et réserves avant l’arrivée des nouvelles saisons sans encombrer votre espace de vente.",
    },
    {
      title: "Valoriser fins de série, expositions et pièces uniques",
      description:
        "Donnez une seconde chance aux modèles d’exposition, derniers exemplaires et articles mis de côté auprès de membres qui recherchent ces perles rares.",
    },
    {
      title: "Préserver l’image de votre enseigne",
      description:
        "Écoulez vos stocks ciblés dans un cadre sélectif et local, sans brader publiquement l’ensemble de votre catalogue courant.",
    },
    {
      title: "Retrait en boutique ou livraison maîtrisée",
      description:
        "Paramétrez la disponibilité en retrait sur place ou la livraison (notamment selon la distance au Luxembourg et en Grande Région) avec un suivi clair.",
    },
    {
      title: "Un cercle dédié aux opportunités rares",
      description:
        "Touchez des acheteurs qui viennent spécifiquement dénicher des pièces uniques ou des fins de collection difficiles à repérer par hasard.",
    },
    {
      title: "Gestion simple et transparente",
      description:
        "Publiez vos articles, suivez vos stocks en temps réel, répondez aux questions produits et gérez vos commandes depuis votre espace partenaire.",
    },
  ];

  const steps = [
    {
      step: "01",
      title: "Créez votre compte partenaire",
      description:
        "Renseignez les informations de votre établissement et validez les conditions partenaires en quelques minutes.",
    },
    {
      step: "02",
      title: "Sélectionnez vos pièces à proposer",
      description:
        "Modèles d’exposition, fins de collection, derniers exemplaires ou pièces uniques : choisissez précisément ce que vous mettez en ligne.",
    },
    {
      step: "03",
      title: "Finalisez la remise et libérez de l’espace",
      description:
        "Organisez le retrait en boutique ou la livraison et suivez vos commandes jusqu’à leur clôture.",
    },
  ];

  const faqs = [
    {
      question: "Est-ce que cela abîme l’image de ma boutique ?",
      answer:
        "Non : au contraire, Locaplux met en avant des pièces sélectionnées dans un esprit de cercle privé, pour faire circuler des modèles d’exposition ou fins de série sans afficher de remises agressives sur tout votre catalogue.",
    },
    {
      question: "Puis-je choisir entre retrait sur place et livraison ?",
      answer:
        "Oui, vous configurez les options adaptées à chaque produit afin de maîtriser la logistique et attirer des clients jusque dans votre point de vente.",
    },
    {
      question: "Quels types d’articles fonctionnent le mieux ?",
      answer:
        "Les pièces uniques, les derniers exemplaires d’une série, les modèles d’exposition en parfait état et les stocks mis de côté avant l’arrivée d’une nouvelle collection.",
    },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B0B0C] text-gray-900 dark:text-[#D1D1D6] transition-colors">
      {/* HERO PARTENAIRES */}
      <Container>
        <section className="mt-10 mb-14 rounded-2xl bg-gradient-to-br from-[#0B0B0C] via-[#131820] to-[#1A3A5F] p-8 md:p-14 text-white shadow-xl border border-white/10">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-[#D4AF37] border border-white/15 mb-4">
            Cercle Privé Locaplux • Partenaires Vérifiés
          </span>

          <h1 className="text-3xl md:text-5xl font-semibold leading-tight tracking-tight max-w-3xl">
            Libérez de l’espace pour vos nouvelles collections et valorisez vos pièces uniques.
          </h1>

          <p className="mt-4 text-neutral-200 text-base md:text-lg max-w-2xl leading-relaxed">
            Locaplux réunit des commerçants partenaires vérifiés et des membres
            à la recherche de fins de collection, modèles d’exposition et
            derniers exemplaires — dans un cadre soigné, local et maîtrisé.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href={`/${currentLocale}/register/partner`}
              className="px-6 py-3 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition shadow-sm"
            >
              Devenir partenaire
            </Link>

            <Link
              href={`/${currentLocale}/home`}
              className="px-5 py-3 rounded-xl bg-white/10 text-white font-medium hover:bg-white/20 border border-white/15 transition"
            >
              Voir la vitrine membres
            </Link>
          </div>
        </section>
      </Container>

      {/* LISTE DES AVANTAGES */}
      <Container>
        <section className="mb-16">
          <div className="max-w-2xl mb-8">
            <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white">
              Pourquoi rejoindre Locaplux en tant que partenaire ?
            </h2>
            <p className="mt-2 text-gray-600 dark:text-gray-400 text-sm md:text-base">
              Une plateforme pensée pour transformer les articles en fin de cycle
              ou mis de côté en opportunités concrètes.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {benefits.map((item) => (
              <div
                key={item.title}
                className="p-6 rounded-2xl bg-gray-50 dark:bg-[#18181A] border border-gray-200/80 dark:border-white/10 flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </Container>

      {/* PARCOURS EN 3 ÉTAPES */}
      <Container>
        <section className="mb-16 rounded-2xl bg-gray-50 dark:bg-[#141417] border border-gray-200/80 dark:border-white/10 p-7 md:p-10">
          <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white mb-6">
            Comment ça fonctionne ?
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {steps.map((s) => (
              <div
                key={s.step}
                className="p-6 rounded-2xl bg-white dark:bg-[#18181A] border border-gray-200/80 dark:border-white/10"
              >
                <span className="text-sm font-bold tracking-wider text-[#1A3A5F] dark:text-[#D4AF37]">
                  ÉTAPE {s.step}
                </span>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mt-2">
                  {s.title}
                </h3>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                  {s.description}
                </p>
              </div>
            ))}
          </div>
        </section>
      </Container>

      {/* QUESTIONS FRÉQUENTES PARTENAIRES */}
      <Container>
        <section className="mb-16">
          <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white mb-6">
            Questions fréquentes des partenaires
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {faqs.map((faq) => (
              <div
                key={faq.question}
                className="p-6 rounded-2xl bg-gray-50 dark:bg-[#18181A] border border-gray-200/80 dark:border-white/10"
              >
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                  {faq.question}
                </h3>
                <p className="mt-2 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                  {faq.answer}
                </p>
              </div>
            ))}
          </div>
        </section>
      </Container>

      {/* APPEL À L'ACTION FINAL + MENTIONS DÉDIÉES AUX PARTENAIRES EN FIN DE PAGE */}
      <section className="bg-neutral-100 dark:bg-[#18181A] border-t border-gray-200 dark:border-white/10 py-14">
        <Container>
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="text-2xl md:text-3xl font-semibold text-gray-900 dark:text-white">
              Prêt à faire de la place dans votre boutique ?
            </h2>
            <p className="mt-3 text-gray-600 dark:text-gray-400 text-sm md:text-base leading-relaxed">
              Créez votre compte partenaire pour commencer à référencer vos
              fins de collection, modèles d’exposition et pièces uniques.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-4">
              <Link
                href={`/${currentLocale}/register/partner`}
                className="px-7 py-3 rounded-xl bg-black dark:bg-white text-white dark:text-black font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition"
              >
                Ouvrir un compte partenaire
              </Link>
            </div>

            <div className="mt-10 pt-8 border-t border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs md:text-sm text-gray-600 dark:text-gray-400">
              <Link
                href={`/${currentLocale}/legal/accept-partner-terms`}
                className="hover:underline"
              >
                Conditions partenaires
              </Link>
              <Link
                href={`/${currentLocale}/legal/pricing`}
                className="hover:underline"
              >
                Conditions tarifaires & commissions
              </Link>
              <Link
                href={`/${currentLocale}/legal/mentions`}
                className="hover:underline"
              >
                Mentions légales
              </Link>
              <Link
                href={`/${currentLocale}/legal/privacy`}
                className="hover:underline"
              >
                Confidentialité (RGPD)
              </Link>
            </div>
          </div>
        </Container>
      </section>
    </div>
  );
}