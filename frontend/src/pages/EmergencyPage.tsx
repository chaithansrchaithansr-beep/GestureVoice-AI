import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertOctagon,
  BellRing,
  CheckCircle2,
  ExternalLink,
  HeartPulse,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
  Volume2,
} from "lucide-react";
import { GlassCard } from "../components/GlassCard";
import { useAuth } from "../context/AuthContext";
import { api } from "../services/api";
import { EmergencyContact } from "../types";
import { SUPPORTED_LANGUAGES } from "../utils/languages";
import { speakMessage } from "../utils/speech";

const EMERGENCY_PRESETS = [
  "Emergency! I need urgent medical help.",
  "I need help.",
  "I need a doctor.",
  "Please call my family.",
];

const COUNTRY_CODES = [
  { code: "91", label: "+91 (IN)" },
  { code: "1", label: "+1 (US/CA)" },
  { code: "44", label: "+44 (UK)" },
  { code: "971", label: "+971 (UAE)" },
  { code: "61", label: "+61 (AU)" },
  { code: "65", label: "+65 (SG)" },
  { code: "81", label: "+81 (JP)" },
  { code: "49", label: "+49 (DE)" },
];

const MEDICAL_ID_STORAGE_KEY = "gesturevoice_medical_id_v1";

function playAttentionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.22, 0.44].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = idx === 1 ? 980 : 780;
      gain.gain.setValueAtTime(0.18, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.19);
    });
  } catch {
    // ignore if browser blocks audio context
  }
}

export const EmergencyPage: React.FC = () => {
  const { settings, gestures } = useAuth();
  const navigate = useNavigate();

  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [selectedMessage, setSelectedMessage] = useState(EMERGENCY_PRESETS[0]);
  const [customMessage, setCustomMessage] = useState("");
  const [language, setLanguage] = useState(settings?.preferred_language || "en");

  // Add Contact Form
  const [cName, setCName] = useState("");
  const [cRel, setCRel] = useState("Family");
  const [countryCode, setCountryCode] = useState("91");
  const [cPhone, setCPhone] = useState("");
  const [cPrimary, setCPrimary] = useState(true);

  // Medical Care Card
  const [medicalInfo, setMedicalInfo] = useState<{
    bloodGroup: string;
    allergies: string;
    careNote: string;
  }>(() => {
    try {
      const raw = localStorage.getItem(MEDICAL_ID_STORAGE_KEY);
      return raw ? JSON.parse(raw) : { bloodGroup: "", allergies: "", careNote: "" };
    } catch {
      return { bloodGroup: "", allergies: "", careNote: "" };
    }
  });
  const [medicalSaved, setMedicalSaved] = useState(false);

  // Explicit Confirmation Modal state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [targetContactId, setTargetContactId] = useState<number | "">("");
  const [openWhatsAppDirectly, setOpenWhatsAppDirectly] = useState(true);
  const [includeLocation, setIncludeLocation] = useState(false);
  const [includeMedical, setIncludeMedical] = useState(true);
  const [soundBeacon, setSoundBeacon] = useState(true);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);

  const [dispatchResult, setDispatchResult] = useState<{
    spoken_message: string;
    tel_uri?: string | null;
    whatsapp_uri?: string | null;
    whatsapp_text?: string;
    sms_body: string;
    location_url?: string | null;
    contact?: EmergencyContact | null;
  } | null>(null);

  const emergencyGestures = gestures.filter((g) => g.is_emergency);
  const activeSosMessage = customMessage.trim() || selectedMessage;

  const loadContacts = () => {
    api
      .get<EmergencyContact[]>("/emergency/contacts")
      .then((list) => {
        setContacts(list);
        if (list.length > 0 && !targetContactId) {
          const primary = list.find((c) => c.is_primary) || list[0];
          setTargetContactId(primary.id);
        }
      })
      .catch(() => setContacts([]));
  };

  useEffect(() => {
    loadContacts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPhone.trim()) return;
    const rawPhone = cPhone.trim();
    const formattedPhone = rawPhone.startsWith("+")
      ? rawPhone
      : `+${countryCode}${rawPhone.replace(/\D/g, "")}`;
    await api.post("/emergency/contacts", {
      name: cName.trim(),
      relationship_label: cRel.trim() || "Family",
      phone_number: formattedPhone,
      is_primary: cPrimary,
    });
    setCName("");
    setCPhone("");
    loadContacts();
  };

  const handleDeleteContact = async (id: number) => {
    await api.del(`/emergency/contacts/${id}`);
    loadContacts();
  };

  const saveMedicalCard = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem(MEDICAL_ID_STORAGE_KEY, JSON.stringify(medicalInfo));
    setMedicalSaved(true);
    setTimeout(() => setMedicalSaved(false), 2000);
  };

  const requestLocation = (checked: boolean) => {
    setIncludeLocation(checked);
    setLocationError(null);
    if (!checked) {
      setCoords(null);
      return;
    }
    if (!navigator.geolocation) {
      setLocationError("Geolocation is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocationError("Location permission denied or unavailable.");
      }
    );
  };

  const openSosConfirmForContact = (contactId?: number) => {
    if (contactId) {
      setTargetContactId(contactId);
    }
    setOpenWhatsAppDirectly(true);
    setConfirmOpen(true);
  };

  const handleConfirmedSOS = async () => {
    setDispatching(true);
    try {
      const medicalSummary = [
        medicalInfo.bloodGroup ? `Blood: ${medicalInfo.bloodGroup}` : "",
        medicalInfo.allergies ? `Allergies: ${medicalInfo.allergies}` : "",
        medicalInfo.careNote ? medicalInfo.careNote : "",
      ]
        .filter(Boolean)
        .join(" | ");

      const res = await api.post<{
        spoken_message: string;
        tel_uri?: string | null;
        whatsapp_uri?: string | null;
        whatsapp_text?: string;
        sms_body: string;
        location_url?: string | null;
        contact?: EmergencyContact | null;
      }>("/emergency/dispatch", {
        message: activeSosMessage,
        language,
        user_confirmed: true,
        include_location: includeLocation && Boolean(coords),
        latitude: coords?.lat,
        longitude: coords?.lng,
        contact_id: targetContactId ? Number(targetContactId) : undefined,
        default_country_code: countryCode,
        medical_note: includeMedical && medicalSummary ? medicalSummary : undefined,
      });

      setDispatchResult(res);
      setConfirmOpen(false);

      if (soundBeacon) {
        playAttentionChime();
      }

      speakMessage({
        text: res.spoken_message,
        language,
        voiceGender: settings?.preferred_voice_gender || "female",
        rate: 0.95,
        volume: 1.0,
      });

      if (openWhatsAppDirectly && res.whatsapp_uri) {
        window.open(res.whatsapp_uri, "_blank", "noopener,noreferrer");
      }
    } finally {
      setDispatching(false);
    }
  };

  const buildDirectWhatsAppLink = (contact: EmergencyContact) => {
    const cleanDigits = contact.phone_number.startsWith("+")
      ? contact.phone_number.replace(/\D/g, "")
      : `${countryCode}${contact.phone_number.replace(/\D/g, "")}`;
    const body = `🚨 EMERGENCY SOS\nMessage: ${activeSosMessage}\nSent via GESTUREVOICE AI`;
    return `https://wa.me/${cleanDigits}?text=${encodeURIComponent(body)}`;
  };

  return (
    <div className="space-y-6">
      {/* Hero SOS Command Banner */}
      <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-r from-rose-950/80 via-rose-900/40 to-slate-950/90 border border-rose-500/45 shadow-2xl shadow-rose-950/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/25 border border-rose-400/50 flex items-center justify-center shrink-0 shadow-lg shadow-rose-900/40">
            <ShieldAlert className="w-8 h-8 text-rose-300" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-rose-300">
              <BellRing className="w-3.5 h-3.5" /> Urgent Assistive Dispatch
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
              Emergency Assistance & WhatsApp SOS
            </h1>
            <p className="text-sm text-rose-100/80 mt-1 max-w-2xl">
              Send urgent WhatsApp messages directly to your trusted contact, speak SOS aloud, share
              your GPS pin, or call with one tap — always with your explicit confirmation.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openSosConfirmForContact()}
          className="px-6 py-4 rounded-2xl bg-gradient-to-r from-rose-600 to-orange-600 hover:brightness-110 text-white font-extrabold text-sm inline-flex items-center gap-2.5 shadow-xl shadow-rose-950/60 transition"
        >
          <AlertOctagon className="w-5 h-5" /> Send Confirmed WhatsApp & Voice SOS
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Emergency Presets & Custom Message */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">Emergency Message & Voice Output</h2>
            <select
              aria-label="SOS output language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            {EMERGENCY_PRESETS.map((msg) => (
              <button
                key={msg}
                type="button"
                onClick={() => {
                  setSelectedMessage(msg);
                  setCustomMessage("");
                }}
                className={`w-full p-3.5 rounded-xl border text-left text-sm font-semibold transition flex items-center justify-between ${
                  !customMessage && selectedMessage === msg
                    ? "bg-rose-500/20 border-rose-400/60 text-white shadow-md shadow-rose-950/30"
                    : "bg-slate-900/75 border-slate-800 text-slate-300 hover:border-rose-500/35"
                }`}
              >
                <span>{msg}</span>
                <Volume2 className="w-4 h-4 text-rose-300 shrink-0" />
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Or Type Custom Emergency Message
            </label>
            <input
              type="text"
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder="e.g., I am at the main gate and need wheelchair help."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-sm text-white"
            />
          </div>

          <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-slate-300">
                Custom Emergency Gestures ({emergencyGestures.length})
              </p>
              <p className="text-[11px] text-slate-400">
                {emergencyGestures.length > 0
                  ? emergencyGestures.map((g) => g.name).join(", ")
                  : "None marked as SOS yet."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/create-gesture")}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-semibold text-sky-300 inline-flex items-center gap-1 hover:border-sky-400/50"
            >
              <Plus className="w-3.5 h-3.5" /> Create Emergency Gesture
            </button>
          </div>
        </GlassCard>

        {/* Emergency Contacts Management with Direct WhatsApp & Call */}
        <GlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-sky-400" /> Emergency Contacts
            </h2>
            <select
              aria-label="Default country code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-sky-300 font-semibold"
            >
              {COUNTRY_CODES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddContact} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              required
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              placeholder="Contact Name"
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="text"
              value={cRel}
              onChange={(e) => setCRel(e.target.value)}
              placeholder="Relation (e.g. Family)"
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <input
              type="tel"
              required
              value={cPhone}
              onChange={(e) => setCPhone(e.target.value)}
              placeholder="Phone (e.g. 9876543210)"
              className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
            <label className="sm:col-span-2 flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={cPrimary}
                onChange={(e) => setCPrimary(e.target.checked)}
                className="accent-sky-400"
              />
              Set as Primary Contact
            </label>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-sky-500/30 to-indigo-500/30 border border-sky-400/40 text-xs font-bold text-sky-100 hover:brightness-110 transition"
            >
              Add Contact
            </button>
          </form>

          <div className="space-y-2.5">
            {contacts.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No emergency contacts saved yet. Add a contact above to enable direct WhatsApp &
                one-tap calling.
              </p>
            ) : (
              contacts.map((c) => (
                <div
                  key={c.id}
                  className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-white flex items-center gap-2">
                      {c.name}
                      {c.is_primary && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-300 text-[10px]">
                          Primary
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {c.relationship_label} • {c.phone_number}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openSosConfirmForContact(c.id)}
                      className="px-3 py-1.5 rounded-lg bg-[#25D366]/20 border border-[#25D366]/45 text-[#6ee7b7] hover:bg-[#25D366]/30 text-xs font-bold inline-flex items-center gap-1.5 transition"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> WhatsApp SOS
                    </button>
                    <a
                      href={`tel:${c.phone_number}`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Phone className="w-3.5 h-3.5" /> Call
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleDeleteContact(c.id)}
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/15"
                      aria-label={`Delete ${c.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </GlassCard>
      </div>

      {/* Emergency Medical & Care ID Card */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <HeartPulse className="w-5 h-5 text-rose-400" /> Emergency Medical & Care ID Card
          </h2>
          {medicalSaved && (
            <span className="text-xs font-semibold text-emerald-300">Saved locally!</span>
          )}
        </div>
        <form onSubmit={saveMedicalCard} className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Blood Group</label>
            <input
              type="text"
              value={medicalInfo.bloodGroup}
              onChange={(e) => setMedicalInfo((p) => ({ ...p, bloodGroup: e.target.value }))}
              placeholder="e.g. O+"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Allergies / Conditions
            </label>
            <input
              type="text"
              value={medicalInfo.allergies}
              onChange={(e) => setMedicalInfo((p) => ({ ...p, allergies: e.target.value }))}
              placeholder="e.g. Asthma, Penicillin"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">Caregiver Note</label>
            <input
              type="text"
              value={medicalInfo.careNote}
              onChange={(e) => setMedicalInfo((p) => ({ ...p, careNote: e.target.value }))}
              placeholder="e.g. Non-verbal, uses GestureVoice"
              className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-rose-400/50 text-xs font-bold text-white"
          >
            Save Medical Card
          </button>
        </form>
      </GlassCard>

      {/* Dispatch Output after explicit confirmation */}
      {dispatchResult && (
        <GlassCard className="border-emerald-500/45 bg-emerald-950/25 space-y-3">
          <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5" /> SOS Alert Spoken & Prepared
          </div>
          <p className="text-lg text-white font-bold">{dispatchResult.spoken_message}</p>
          {dispatchResult.whatsapp_text && (
            <pre className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 whitespace-pre-wrap font-sans">
              {dispatchResult.whatsapp_text}
            </pre>
          )}
          <div className="flex flex-wrap gap-2.5">
            {dispatchResult.whatsapp_uri && (
              <a
                href={dispatchResult.whatsapp_uri}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-xl bg-[#25D366] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-4 h-4" /> Open WhatsApp Message
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {dispatchResult.tel_uri && (
              <a
                href={dispatchResult.tel_uri}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" /> Call {dispatchResult.contact?.name}
              </a>
            )}
            {dispatchResult.contact && (
              <a
                href={`sms:${dispatchResult.contact.phone_number}?body=${encodeURIComponent(
                  dispatchResult.sms_body
                )}`}
                className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-xs font-bold"
              >
                Open SMS Draft
              </a>
            )}
          </div>
        </GlassCard>
      )}

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <GlassCard className="max-w-md w-full border-rose-500/50 space-y-4">
            <h3 className="text-xl font-extrabold text-white flex items-center gap-2">
              <ShieldAlert className="w-6 h-6 text-rose-400" /> Confirm Emergency SOS
            </h3>
            <p className="text-sm text-slate-300">
              Message: <strong className="text-white">“{activeSosMessage}”</strong>
            </p>

            {contacts.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Recipient Contact
                </label>
                <select
                  value={targetContactId}
                  onChange={(e) => setTargetContactId(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                >
                  {contacts.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.relationship_label} — {c.phone_number})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-2">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={openWhatsAppDirectly}
                  onChange={(e) => setOpenWhatsAppDirectly(e.target.checked)}
                  className="mt-0.5 accent-[#25D366]"
                />
                <span>
                  <strong className="text-[#6ee7b7] inline-flex items-center gap-1">
                    <MessageSquare className="w-3.5 h-3.5" /> Open WhatsApp SOS directly
                  </strong>
                  <br />
                  Launches WhatsApp with your message & details pre-filled for immediate send.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={includeLocation}
                  onChange={(e) => requestLocation(e.target.checked)}
                  className="mt-0.5 accent-sky-400"
                />
                <span>
                  <strong className="text-white inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-sky-400" /> Share GPS location
                  </strong>
                  <br />
                  Only included when you explicitly check this box.
                  {coords && (
                    <span className="block text-emerald-300 mt-1">
                      Coordinates ready: {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                    </span>
                  )}
                  {locationError && (
                    <span className="block text-amber-300 mt-1">{locationError}</span>
                  )}
                </span>
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={includeMedical}
                  onChange={(e) => setIncludeMedical(e.target.checked)}
                  className="accent-rose-400"
                />
                Include saved Medical ID note in WhatsApp alert
              </label>

              <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={soundBeacon}
                  onChange={(e) => setSoundBeacon(e.target.checked)}
                  className="accent-amber-400"
                />
                Play audible attention SOS chime
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
              {contacts.length > 0 && targetContactId && (
                <a
                  href={buildDirectWhatsAppLink(
                    contacts.find((c) => c.id === Number(targetContactId)) || contacts[0]
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-[#25D366]/20 border border-[#25D366]/50 text-xs font-bold text-[#6ee7b7] inline-flex items-center gap-1.5"
                >
                  <MessageSquare className="w-3.5 h-3.5" /> Quick WhatsApp
                </a>
              )}
              <button
                type="button"
                disabled={dispatching}
                onClick={() => void handleConfirmedSOS()}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-600 hover:brightness-110 text-xs font-extrabold text-white"
              >
                {dispatching ? "Preparing SOS..." : "Confirm & Send SOS"}
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
};
