"use client";

import Link from "next/link";

export default function CGVPage() {
  return (
    <div className="max-w-3xl mx-auto py-10 px-4 space-y-8">
      <header>
        <p className="text-xs font-medium tracking-[0.2em] text-neutral-500 dark:text-neutral-400 uppercase">
          Locaplux • Conditions Générales de Vente (B2B)
        </p>

        <h1 className="mt-2 text-3xl font-semibold text-neutral-900 dark:text-white">
          Conditions Générales de Vente — Partenaires Professionnels
        </h1>

        <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-400">
          Les présentes Conditions Générales de Vente (ci-après les « CGV
          Partenaires ») encadrent l&apos;accès et l&apos;utilisation de la
          plateforme Locaplux par les vendeurs professionnels (ci-après les «
          Partenaires »).
        </p>
      </header>

      <section className="space-y-6 text-sm text-neutral-700 dark:text-neutral-300 leading-relaxed">
        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
1. Rôle d&apos;intermédiaire de Locaplux
          </h2>
          <p className="mt-2">
            Locaplux exploite une place de marché en ligne permettant à des
            vendeurs professionnels de proposer leurs biens à la vente. Locaplux
            agit exclusivement en qualité d&apos;intermédiaire technique et de
            mandataire d&apos;encaissement dans les limites prévues aux
            présentes CGV.
          </p>
          <p className="mt-2">
            Locaplux n&apos;est pas le vendeur des produits mis en ligne et
            n&apos;acquiert à aucun moment la propriété des stocks des
            Partenaires. Le contrat de vente est conclu directement entre le
            Partenaire et l&apos;Acheteur.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
2. Éligibilité, KYC, conformité GPSR / REP et obligations du Partenaire
          </h2>
          <p className="mt-2">
            L&apos;accès aux fonctionnalités de vente est réservé aux
            professionnels légalement établis et disposant des autorisations
            requises pour exercer leur activité et vendre les produits proposés.
          </p>
          <ul className="list-disc ml-6 mt-2 space-y-1">
            <li>
              Exactitude de l&apos;identité commerciale, des coordonnées, des
              informations de vérification (KYC) et du numéro de TVA le cas
              échéant (affichées sobrement sans lien externe cliquable lorsque
              requis) ;
            </li>
            <li>
              Conformité des produits, descriptions, photographies, dimensions,
              mentions d&apos;état (neuf, reconditionné, occasion, sur mesure)
              et normes de sécurité applicables, notamment au titre du
              Règlement général sur la sécurité des produits (<strong>GPSR</strong>
              : fabricant, personne responsable dans l&apos;UE et avertissements
              de sécurité). L&apos;ajout d&apos;une photo de l&apos;emballage
              d&apos;origine reste optionnel et ne doit jamais induire
              l&apos;acheteur en erreur ;
            </li>
            <li>
              Conformité <strong>REP (Responsabilité Élargie du Producteur)</strong>{" "}
              et éco-contributions dans les pays et filières ciblés (notamment
              identifiant unique IDU en France, numéros LUCID et WEEE en
              Allemagne, éco-organismes au Luxembourg tels que Valorlux,
              Ecotrel ou Ecobatterien), incluant l&apos;attestation et la mise à
              jour régulière des identifiants sur le compte Partenaire ;
            </li>
            <li>
              Disponibilité réelle des stocks et mise à jour des prix et
              conditions de retrait ou de livraison ;
            </li>
            <li>
              Respect des obligations légales d&apos;information
              précontractuelle, de droit de rétractation, de garanties légales
              (conformité et vices cachés) et de service après-vente ;
            </li>
            <li>
              Respect des règles fiscales et déclaratives applicables à son
              activité, ainsi que l&apos;interdiction de tout contournement de la
              plateforme visant à détourner des transactions avant achat.
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
3. Offres tarifaires, commissions et facturation mensuelle B2B
          </h2>
          <p className="mt-2">
            Sauf accord écrit contraire ou exonération ponctuelle accordée par
            Locaplux, les offres applicables aux Partenaires (hors TVA) sont les
            suivantes :
          </p>
          <ul className="list-disc ml-6 mt-2 space-y-1">
            <li>
              <strong>Offre Bronze :</strong> 12 % de commission HTVA par
              transaction, sans abonnement mensuel fixe ;
            </li>
            <li>
              <strong>Offre Argent :</strong> 10 % de commission HTVA par
              transaction + un abonnement mensuel de 99 € HTVA / mois (avec les
              avantages associés à l&apos;offre) ;
            </li>
            <li>
              <strong>Offre Gold :</strong> conditions tarifaires et de
              commission personnalisées, attribuées uniquement sur demande et
              après accord exprès de Locaplux.
            </li>
          </ul>
          <p className="mt-2">
            <strong>Assiette de la commission :</strong> la commission est
            calculée uniquement sur le prix des articles vendus (hors frais de
            livraison).
          </p>
          <p className="mt-2">
            <strong>Facturation et TVA :</strong> Locaplux établit une
            facturation mensuelle B2B récapitulant notamment les commissions
            nettes (compte tenu des éventuels avoirs), l&apos;abonnement
            mensuel applicable et les éventuelles options de mise en avant
            (boosts). La TVA applicable est déterminée selon la réglementation en
            vigueur au Grand-Duché de Luxembourg (taux standard de 17 %) ou le
            mécanisme d&apos;autoliquidation intracommunautaire lorsque les
            conditions légales sont réunies.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
4. Encaissement, reversements et rétrofacturations
          </h2>
          <p className="mt-2">
            Les paiements des acheteurs sont traités via Stripe Connect selon
            les modalités techniques de la plateforme. Le Partenaire autorise
            Locaplux à percevoir les sommes dues au titre des commissions,
            abonnements et services optionnels.
          </p>
          <p className="mt-2">
            En cas de remboursement, d&apos;annulation, de litige ou de
            rétrofacturation (<em>chargeback</em>) initié par un acheteur ou un
            établissement bancaire, le Partenaire reste seul responsable du
            bien-fondé de la transaction et s&apos;engage à indemniser
            Locaplux de toute somme, frais ou pénalité imputés à Locaplux de ce
            fait.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
5. Livraison, rétractation, retours et folders numériques
          </h2>
          <p className="mt-2">
            Le Partenaire organise et assume la livraison ou la mise à
            disposition des produits selon les modalités indiquées sur la
            plateforme. Il traite directement les demandes de rétractation, de
            retour, d&apos;échange, de remboursement et de garantie. Les
            conditions propres au Partenaire complètent le droit applicable et ne
            peuvent en aucun cas réduire les droits légaux impératifs de
            l&apos;Acheteur.
          </p>
          <p className="mt-2">
            <strong>Folders promotionnels numériques :</strong> les visuels,
            offres et promotions diffusés via l&apos;espace folder du
            Partenaire doivent respecter les règles de publicité loyale, de
            transparence tarifaire et de conformité produit.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
6. Conformité fiscale et déclaration DAC7
          </h2>
          <p className="mt-2">
            Le Partenaire reconnaît que Locaplux peut être tenue, en application
            de la directive européenne relative à la coopération administrative
            (DAC7) et des lois fiscales applicables, de collecter, vérifier et
            transmettre aux autorités fiscales compétentes certaines informations
            relatives à l&apos;identité et aux transactions du Partenaire.
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
7. Limitation de responsabilité et garantie
          </h2>
          <p className="mt-2">
            Locaplux fournit la plateforme dans le cadre d&apos;une obligation de
            moyens et ne garantit ni un volume de ventes ni l&apos;absence
            d&apos;interruptions techniques temporaires. Locaplux exclut toute
            responsabilité indirecte ou perte de chiffre d&apos;affaires, de
            marge, de clientèle ou de données, dans les limites autorisées par
            la loi.
          </p>
          <p className="mt-2">
            Le Partenaire garantit Locaplux contre toute réclamation, action ou
            sanction d&apos;un tiers ou d&apos;une autorité résultant d&apos;un
            manquement du Partenaire à ses obligations légales ou
            contractuelles (notamment GPSR, REP, garanties légales ou propriété
            intellectuelle).
          </p>
        </div>

        <div>
          <h2 className="text-lg font-semibold text-neutral-900 dark:text-white">
8. Suspension, résiliation, modification et droit applicable
          </h2>
          <p className="mt-2">
            Locaplux peut masquer temporairement une annonce, suspendre ou
            restreindre l&apos;accès d&apos;un compte Partenaire en cas de
            suspicion de fraude, manquement documentaire GPSR/REP, manquement
            grave, impayés, non-conformité répétée ou risque pour la sécurité
            de la plateforme.
          </p>
          <p className="mt-2">
            Locaplux peut faire évoluer les présentes CGV et ses grilles
            tarifaires ; toute modification tarifaire ou substantielle sera
            notifiée aux Partenaires avec un préavis raisonnable et
            s&apos;appliquera aux opérations postérieures à son entrée en
            vigueur.
          </p>
          <p className="mt-2">
            Les présentes CGV sont soumises au <strong>droit luxembourgeois</strong>.
            Tout litige qui n&apos;aurait pu être réglé à l&apos;amiable relève
            de la compétence exclusive des juridictions du Grand-Duché de
            Luxembourg, sous réserve des dispositions légales impératives
            contraires.
          </p>
        </div>
      </section>

      <div className="pt-4">
        <Link href="/" className="text-sm underline">
          Retour à l&apos;accueil
        </Link>
      </div>
    </div>
  );
}