"use client";

import { useEffect, useState, FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

interface CategoryFormData {
  id: string;
  name: string;
  name_fr: string;
  name_en: string;
  name_lu: string;
  root: string;
  parent: string;
  active: boolean;
  validated: boolean;
  products?: { id: string; name: string; status: string }[];
}

export default function AdminCategoryDetails() {
  const params = useParams();
  const router = useRouter();
  const locale = String(params?.locale || "fr");
  const id = String(params?.id || "");

  const [form, setForm] = useState<CategoryFormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let activeMounted = true;

    async function loadCategory() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || "Catégorie introuvable");
        }
        if (activeMounted) {
          setForm({
            id: data.id || id,
            name: data.name || "",
            name_fr: data.name_fr || "",
            name_en: data.name_en || "",
            name_lu: data.name_lu || "",
            root: data.root || "",
            parent: data.parent || "",
            active: Boolean(data.active),
            validated: Boolean(data.validated),
            products: Array.isArray(data.products) ? data.products : [],
          });
        }
      } catch (err: any) {
        if (activeMounted) {
          setError(err?.message || "Erreur lors du chargement de la catégorie");
        }
      } finally {
        if (activeMounted) {
          setLoading(false);
        }
      }
    }

    loadCategory();
    return () => {
      activeMounted = false;
    };
  }, [id]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;

    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name.trim(),
          name_fr: form.name_fr.trim() || null,
          name_en: form.name_en.trim() || null,
          name_lu: form.name_lu.trim() || null,
          root: form.root.trim() || null,
          parent: form.parent.trim() || null,
          active: form.active,
          validated: form.validated,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Impossible d'enregistrer la catégorie");
      }

      setSuccess("Catégorie mise à jour avec succès.");
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!form) return;
    const confirmed = window.confirm(
      `Supprimer définitivement la catégorie « ${form.name || form.id} » ?`
    );
    if (!confirmed) return;

    setDeleting(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch(`/api/admin/categories/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Suppression impossible");
      }

      router.push(`/${locale}/admin/categories`);
      router.refresh();
    } catch (err: any) {
      setError(err?.message || "Erreur lors de la suppression");
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Catégorie #{id}
          </h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Modifier les informations, traductions et statuts de la catégorie.
          </p>
        </div>

        <Link
          href={`/${locale}/admin/categories`}
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-white/15 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 transition"
        >
          Retour aux catégories
        </Link>
      </div>

      {loading && (
        <div className="p-6 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0F0F10] text-sm text-gray-600 dark:text-gray-400">
          Chargement de la catégorie...
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-700 text-sm">
          {success}
        </div>
      )}

      {!loading && form && (
        <form
          onSubmit={handleSubmit}
          className="p-6 rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-[#0F0F10] shadow-sm space-y-5"
        >
          <div>
            <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
              Nom principal *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                Nom (FR)
              </label>
              <input
                type="text"
                value={form.name_fr}
                onChange={(e) => setForm({ ...form, name_fr: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                Nom (EN)
              </label>
              <input
                type="text"
                value={form.name_en}
                onChange={(e) => setForm({ ...form, name_en: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                Nom (LU)
              </label>
              <input
                type="text"
                value={form.name_lu}
                onChange={(e) => setForm({ ...form, name_lu: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                Catégorie racine (root)
              </label>
              <input
                type="text"
                value={form.root}
                onChange={(e) => setForm({ ...form, root: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-800 dark:text-gray-200 mb-1">
                Catégorie parente (parent)
              </label>
              <input
                type="text"
                value={form.parent}
                onChange={(e) => setForm({ ...form, parent: e.target.value })}
                className="w-full rounded-xl border border-gray-300 dark:border-white/15 bg-transparent px-3.5 py-2 text-sm text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm({ ...form, active: e.target.checked })}
                className="rounded border-gray-300"
              />
              Catégorie active
            </label>

            <label className="inline-flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={form.validated}
                onChange={(e) => setForm({ ...form, validated: e.target.checked })}
                className="rounded border-gray-300"
              />
              Catégorie validée
            </label>
          </div>

          {form.products && form.products.length > 0 && (
            <div className="pt-3 border-t border-gray-200 dark:border-white/10">
              <p className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Produits liés ({form.products.length}) : suppression désactivée tant que des produits y sont associés.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200 dark:border-white/10">
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting || saving || (form.products && form.products.length > 0)}
              className="px-4 py-2 rounded-xl border border-red-300 text-red-600 hover:bg-red-50 disabled:opacity-40 text-sm font-medium transition"
            >
              {deleting ? "Suppression..." : "Supprimer"}
            </button>

            <button
              type="submit"
              disabled={saving || deleting}
              className="px-5 py-2.5 rounded-xl bg-black dark:bg-white text-white dark:text-black text-sm font-medium hover:opacity-90 disabled:opacity-50 transition"
            >
              {saving ? "Enregistrement..." : "Enregistrer les modifications"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}