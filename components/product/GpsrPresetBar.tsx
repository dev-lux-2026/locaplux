"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

export interface GpsrPreset {
  id: string;
  label: string;
  manufacturerName: string;
  manufacturerAddress: string;
  manufacturerEmail: string;
  euResponsibleName: string;
  euResponsibleAddress: string;
  euResponsibleEmail?: string | null;
  safetyWarnings?: string | null;
  isDefault: boolean;
}

export interface GpsrFormFields {
  manufacturerName: string;
  manufacturerAddress: string;
  manufacturerEmail: string;
  euResponsibleName: string;
  euResponsibleAddress: string;
  euResponsibleEmail: string;
  safetyWarnings: string;
}

interface GpsrPresetBarProps {
  value: GpsrFormFields;
  onChange: (next: GpsrFormFields) => void;
}

function mergeUnique(values: Array<string | null | undefined>, sep = " | "): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = (raw ?? "").trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out.join(sep);
}

function mergePresets(selected: GpsrPreset[]): GpsrFormFields {
  return {
    manufacturerName: mergeUnique(selected.map((p) => p.manufacturerName)),
    manufacturerAddress: mergeUnique(selected.map((p) => p.manufacturerAddress)),
    manufacturerEmail: mergeUnique(selected.map((p) => p.manufacturerEmail)),
    euResponsibleName: mergeUnique(selected.map((p) => p.euResponsibleName)),
    euResponsibleAddress: mergeUnique(selected.map((p) => p.euResponsibleAddress)),
    euResponsibleEmail: mergeUnique(selected.map((p) => p.euResponsibleEmail)),
    safetyWarnings: mergeUnique(
      selected.map((p) => p.safetyWarnings),
      "\n---\n"
    ),
  };
}

export default function GpsrPresetBar({ value, onChange }: GpsrPresetBarProps) {
  const [presets, setPresets] = useState<GpsrPreset[]>([]);
  const [loading, setLoading] = useState(false);
  const [multiMode, setMultiMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [initializedDefault, setInitializedDefault] = useState(false);

  const [showSaveModal, setShowSaveModal] = useState(false);
  const [label, setLabel] = useState("");
  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchPresets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/partner/gpsr-presets", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as GpsrPreset[];
      setPresets(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPresets();
  }, [fetchPresets]);

  useEffect(() => {
    if (initializedDefault || presets.length === 0) return;
    const def = presets.find((p) => p.isDefault);
    const isFormEmpty =
      !value.manufacturerName.trim() &&
      !value.manufacturerAddress.trim() &&
      !value.euResponsibleName.trim();

    if (def && isFormEmpty) {
      setSelectedIds([def.id]);
      onChange(mergePresets([def]));
    }
    setInitializedDefault(true);
  }, [presets, initializedDefault, value, onChange]);

  const activePreset = useMemo(
    () => presets.find((p) => p.id === selectedIds[0]) ?? null,
    [presets, selectedIds]
  );

  const applySelection = (ids: string[]) => {
    setSelectedIds(ids);
    const chosen = presets.filter((p) => ids.includes(p.id));
    if (chosen.length > 0) {
      onChange(mergePresets(chosen));
      setFeedback(
        chosen.length > 1
          ? `${chosen.length} fabricants fusionnés (EAN inchangé).`
          : `Preset « ${chosen[0].label} » appliqué (EAN inchangé).`
      );
    }
  };

  const handleSelectSingle = (id: string) => {
    if (!id) {
      setSelectedIds([]);
      return;
    }
    applySelection([id]);
  };

  const handleToggleMulti = (id: string) => {
    const exists = selectedIds.includes(id);
    const next = exists
      ? selectedIds.filter((x) => x !== id)
      : [...selectedIds, id];
    setSelectedIds(next);
    const chosen = presets.filter((p) => next.includes(p.id));
    if (chosen.length > 0) {
      onChange(mergePresets(chosen));
    }
  };

  const handleSavePreset = async () => {
    if (!label.trim() || !value.manufacturerName.trim()) {
      setFeedback("Renseigne un libellé et un nom de fabricant.");
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/partner/gpsr-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: label.trim(),
          manufacturerName: value.manufacturerName.trim(),
          manufacturerAddress: value.manufacturerAddress.trim(),
          manufacturerEmail: value.manufacturerEmail.trim(),
          euResponsibleName: value.euResponsibleName.trim(),
          euResponsibleAddress: value.euResponsibleAddress.trim(),
          euResponsibleEmail: value.euResponsibleEmail.trim() || null,
          safetyWarnings: value.safetyWarnings.trim() || null,
          isDefault: saveAsDefault,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setFeedback(err?.error || "Erreur lors de l'enregistrement.");
        return;
      }
      const created = (await res.json()) as GpsrPreset;
      setLabel("");
      setSaveAsDefault(false);
      setShowSaveModal(false);
      await fetchPresets();
      setSelectedIds([created.id]);
      setFeedback(`Preset « ${created.label} » enregistré.`);
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    const res = await fetch(`/api/partner/gpsr-presets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    if (res.ok) {
      await fetchPresets();
      setFeedback("Preset par défaut mis à jour.");
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/partner/gpsr-presets/${id}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      await fetchPresets();
      setFeedback("Preset supprimé.");
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-slate-900">
            Carnet fabricants &amp; responsables UE (GPSR)
          </p>
          <p className="text-xs text-slate-500">
            Le code EAN reste manuel et unique par fiche produit.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMultiMode((m) => !m);
              setFeedback(null);
            }}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
              multiMode
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            {multiMode ? "Mode lot (multi-marques)" : "Choix multiple (lots)"}
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSaveModal((s) => !s);
              setFeedback(null);
            }}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
          >
            Enregistrer ce fabricant
          </button>
        </div>
      </div>

      {!multiMode ? (
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedIds[0] ?? ""}
            onChange={(e) => handleSelectSingle(e.target.value)}
            disabled={loading}
            className="min-w-[240px] flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="">
              {loading ? "Chargement des presets..." : "Choisir un preset fabricant..."}
            </option>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label} — {preset.manufacturerName}
                {preset.isDefault ? " (Défaut)" : ""}
              </option>
            ))}
          </select>

          {activePreset && !activePreset.isDefault && (
            <button
              type="button"
              onClick={() => handleSetDefault(activePreset.id)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-100"
            >
              Définir par défaut
            </button>
          )}

          {activePreset && (
            <button
              type="button"
              onClick={() => handleDelete(activePreset.id)}
              className="rounded-md border border-red-200 bg-white px-2.5 py-2 text-xs text-red-600 hover:bg-red-50"
            >
              Supprimer
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {presets.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun preset enregistré.</p>
          ) : (
            presets.map((preset) => {
              const checked = selectedIds.includes(preset.id);
              return (
                <label
                  key={preset.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-md border p-2 text-xs ${
                    checked
                      ? "border-slate-900 bg-white"
                      : "border-slate-200 bg-white/70 hover:bg-white"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleMulti(preset.id)}
                    className="mt-0.5"
                  />
                  <span className="leading-snug">
                    <strong className="text-slate-900">{preset.label}</strong>
                    {preset.isDefault ? " · Défaut" : ""}
                    <span className="block text-slate-500">
                      {preset.manufacturerName}
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>
      )}

      {showSaveModal && (
        <div className="rounded-md border border-slate-200 bg-white p-3 space-y-2.5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Libellé du preset (ex. Bosch Outillage)"
              className="flex-1 rounded-md border border-slate-300 px-3 py-1.5 text-sm"
            />
            <label className="flex items-center gap-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={saveAsDefault}
                onChange={(e) => setSaveAsDefault(e.target.checked)}
              />
              Définir par défaut
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSaveModal(false)}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-700"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePreset}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              {saving ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </div>
      )}

      {feedback && <p className="text-xs text-slate-600">{feedback}</p>}
    </div>
  );
}