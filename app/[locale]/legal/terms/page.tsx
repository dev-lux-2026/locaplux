"use client";

import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#0B0B0C]">
      <div className="max-w-4xl mx-auto py-12 px-4 lg:px-0 space-y-10">

        {/* HEADER */}
        <header className="space-y-3">
          <p className="text-xs font-medium tracking-[0.2em] text-gray-500 dark:text-gray-400 uppercase">
            Locaplux • Légal
          </p>

          <h1 className="text-3xl lg:text-4xl font-semibold text-gray-900 dark:text-white">
            Conditions Générales d’Utilisation — Acheteurs
          </h1>

          <p className="text-sm text-gray-600 dark:text-gray-400 max-w-2xl">
            Les présentes conditions s’appliquent aux utilisateurs achetant des produits sur la plateforme Locaplux.
          </p>
        </header>

        {/* CONTENU ACHETEURS */}
        <section className="bg-white dark:bg-[#0F0F10] border border-gray-200 dark:border-white/10 rounded-2xl p-8 shadow-sm space-y-8 text-sm">

          {/* 1. Objet */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
1. Objet et formation du contrat de vente
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              Locaplux est une plateforme d’intermédiation permettant la mise en relation entre des vendeurs professionnels (« Partenaires ») et des acheteurs (« Clients »). Locaplux n’est pas vendeur des articles proposés et n’est pas partie au contrat de vente : chaque commande donne naissance à un contrat conclu directement entre le Client et le Partenaire concerné.
            </p>
          </div>

          {/* 2. Définitions */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
2. Définitions
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              « Partenaire » : vendeur professionnel utilisant Locaplux pour proposer ses produits.<br />
              « Client » : acheteur utilisant Locaplux pour passer commande.<br />
              « Commande » : achat conclu directement entre le Client et le Partenaire.<br />
              « Stripe Connect » : prestataire de services de paiement sécurisé utilisé pour encaisser et répartir les fonds.
            </p>
          </div>

          {/* 3. Obligations et vérification à la livraison */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
3. Obligations des utilisateurs et réception des commandes
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              Le Client s’engage à fournir des informations exactes et à respecter les conditions du Partenaire. Lors de la livraison ou du retrait (notamment pour les meubles et articles volumineux), le Client doit vérifier l’état apparent du bien et formuler des réserves précises et motivées sur le bon de livraison en cas d’avarie ou de manquant, puis en informer rapidement le Partenaire.
            </p>
          </div>

          {/* 4. Droit de rétractation et exceptions légales */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
4. Droit de rétractation et exceptions légales
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              Lorsque le Client agit en tant que consommateur au sens de la loi applicable, il dispose en principe d’un délai légal de rétractation de 14 jours à compter de la réception du bien, selon les modalités et conditions de retour définies par le Partenaire vendeur.
            </p>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed mt-3">
              Conformément aux dispositions légales applicables (notamment le Code de la consommation luxembourgeois — article L. 222-9 — et la Directive européenne 2011/83/UE relative aux droits des consommateurs, dont les textes font foi), le droit de rétractation est exclu dans tous les cas prévus par la loi, et notamment pour les biens confectionnés selon les spécifications du consommateur ou nettement personnalisés, les biens susceptibles de se détériorer ou de se périmer rapidement, les biens scellés ne pouvant être renvoyés pour des raisons de protection de la santé ou d’hygiène et qui ont été descellés après la livraison, ainsi que pour les biens qui, après avoir été livrés et de par leur nature, sont mélangés de manière indissociable avec d’autres articles.
            </p>
          </div>

          {/* 5. Garanties légales, conformité et responsabilités */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
5. Garanties légales, conformité et responsabilités
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              Locaplux n’est pas partie au contrat de vente. Le Partenaire est seul responsable de la conformité des produits, des informations de sécurité (GPSR), des éventuelles mentions d’emballage d’origine, des obligations REP / éco-contributions applicables, des descriptions, des prix, des taxes, de la livraison, des retours, des remboursements et des garanties légales (conformité et vices cachés). Les conditions propres au Partenaire complètent le droit applicable et ne peuvent en aucun cas réduire les droits légaux impératifs du Client. Locaplux ne peut être tenue responsable des manquements imputables au Partenaire ou au transporteur, ni des litiges entre Client et Partenaire.
            </p>
          </div>

          {/* 6. Données personnelles, contact et droit applicable */}
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
6. Données personnelles, contact et droit applicable
            </h2>
            <p className="text-gray-700 dark:text-gray-300 leading-relaxed">
              Locaplux traite les données conformément au RGPD, selon les modalités décrites dans notre{" "}
              <Link href="/legal/privacy" className="underline text-black dark:text-white">
                Politique de confidentialité
              </Link>
              . Toute demande relative à une commande doit être adressée au Partenaire via la messagerie sécurisée Locaplux. Les présentes conditions sont régies par le droit luxembourgeois.
            </p>
          </div>

        </section>

        {/* Lien discret vers les CGP / CGV Partenaires */}
        <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
          Vous êtes vendeur professionnel ? Consultez les{" "}
          <Link href="/legal/cgv" className="underline text-gray-800 dark:text-gray-200">
            Conditions Générales de Vente — Partenaires Professionnels
          </Link>
          .
        </p>

      </div>
    </div>
  );
}