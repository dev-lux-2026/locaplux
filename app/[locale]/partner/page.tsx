import Link from "next/link";
import Container from "@/components/Container";

export default async function PartnerLandingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const currentLocale = locale || "fr";

  const benefits = [
    {
      badge: "Rentabilité au m²",
      title: "Ne laissez plus une place d’exposition bloquée sur un article non commandable",
      description:
        "Lorsqu’un produit ne peut plus être commandé en usine — plus d’autres mesures, finitions ou configurations possibles — il occupe un espace précieux sans potentiel de réassort. Mettez-le en avant ici, emballez-le ou rangez-le proprement pour libérer la place au profit d’un produit à pleine valeur.",
    },
    {
      badge: "Marge Protégée",
      title: "Évitez que la démarque en boutique ne cannibalise vos ventes à pleine marge",
      description:
        "Lorsqu’un client entre en magasin et choisit un article démarqué pour liquider, il peut renoncer à un produit plus coûteux et plus rentable. Déplacer ces pièces vers Locaplux préserve la valeur et la marge de votre point de vente.",
    },
    {
      badge: "Image & Actualité",
      title: "Gardez un magasin toujours aligné avec les marques et les nouveautés",
      description:
        "Évitez l’effet boutique vieillotte avec des références anciennes qui ne suivent plus le rythme. Mettez en scène les dernières collections en phase avec les campagnes des marques et des usines pendant que vos fins de cycle circulent ailleurs.",
    },
    {
      badge: "Audience Ciblée",
      title: "Une vitrine dédiée à des acheteurs qui cherchent précisément ces pièces",
      description:
        "En magasin, vous attendez souvent qu’un visiteur s’intéresse par hasard à un article difficile à écouler. Ici, les membres viennent délibérément chercher des fins de collection, modèles d’exposition, derniers exemplaires et pièces uniques.",
    },
    {
      badge: "Retrait & Livraison",
      title: "Maîtrisez la remise en boutique ou la livraison locale",
      description:
        "Choisissez pour chaque article entre retrait sur place — idéal pour faire découvrir votre espace — ou livraison selon la distance au Luxembourg et en Grande Région.",
    },
    {
      badge: "Gagnant-Gagnant",
      title: "Un cercle équilibré pour les partenaires comme pour les membres",
      description:
        "Les partenaires accélèrent la rotation de leurs pièces et protègent leur image ; les acheteurs accèdent en toute confiance à des opportunités rares qu’on ne croise d’ordinaire que par hasard.",
    },
  ];

  const steps = [
    {
      step: "01",
      title: "Ouvrez votre compte partenaire",
      description:
        "Renseignez les informations de votre établissement et validez les conditions partenaires pour accéder à votre espace.",
    },
    {
      step: "02",
      title: "Faites circuler vos pièces ciblées",
      description:
        "Modèles d’exposition, fins de série, derniers exemplaires ou pièces uniques : publiez ce que vous souhaitez faire tourner pour libérer de l’espace.",
    },
    {
      step: "03",
      title: "Remettez l’article & accueillez les nouveautés",
      description:
        "Organisez le retrait en boutique ou la livraison, suivez vos commandes et consacrez vos rayons aux collections actuelles.",
    },
  ];

  const faqs = [
    {
      question: "Pourquoi sortir ces articles du flux principal de ma boutique ?",
      answer:
        "Parce qu’un modèle d’exposition ou une fin de série qui occupe une place clé sans réassort possible freine la mise en avant de vos nouveautés, et qu’une démarque visible en magasin peut détourner un client d’un produit à forte marge.",
    },
    {
      question: "Est-ce adapté aux pièces uniques et modèles d’exposition ?",
      answer:
        "Oui, c’est le cœur même de Locaplux : valoriser des articles rares, derniers exemplaires ou modèles d’exposition auprès d’acheteurs qui recherchent ce type d’opportunité.",
    },
    {
      question: "Puis-je gérer le retrait en boutique et la livraison ?",
      answer:
        "Oui, vous paramétrez les modalités adaptées à vos articles et suivez vos échanges et commandes depuis votre espace partenaire.",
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
            Libérez vos espaces d’exposition, protégez vos marges et restez toujours à la page.
          </h1>

          <p className="mt-4 text-neutral-200 text-base md:text-lg max-w-2xl leading-relaxed">
            Locaplux permet aux commerçants partenaires de valoriser leurs fins
            de collection, modèles d’exposition, derniers exemplaires et pièces
            uniques auprès de membres qui les recherchent activement : vous
            libérez de l’espace pour vos nouveautés et protégez vos marges en
            boutique — un modèle gagnant-gagnant pour votre enseigne et pour
            l’acheteur.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              href={`/${currentLocale}/register/partner`}
              className="px-6 py-3 rounded-xl bg-white text-black font-semibold hover:bg-neutral-200 transition shadow-sm"
            >
              Créer mon compte partenaire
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
              Des leviers concrets pour optimiser votre espace, préserver vos
              marges et maintenir une vitrine toujours actuelle.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {benefits.map((item) => (
              <div
                key={item.title}
                className="p-6 rounded-2xl bg-gray-50 dark:bg-[#18181A] border border-gray-200/80 dark:border-white/10 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#1A3A5F] dark:text-[#D4AF37] mb-2">
                    {item.badge}
                  </span>
                  <h3 className="text-lg font-semibold text-gray-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-2.5 text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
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
              Créez votre compte partenaire pour commencer à faire circuler vos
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