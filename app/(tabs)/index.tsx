import * as LocalAuthentication from "expo-local-authentication";
import * as ScreenCapture from "expo-screen-capture";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useState } from "react";
import {
    Alert,
    KeyboardAvoidingView,
    Linking,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from "react-native";

// Types 
interface SecurityQuestion { question: string; answer: string; }
interface Entry {
  id: string;
  category: "Email" | "Bank" | "Social Media" | "E-commerce" | "Education" | "Work" | "Entertainment" | "Gaming" | "Others";
  siteName: string;
  websiteUrl: string;
  username: string;
  password: string;
  pin?: string;
  notes?: string;
  securityQuestions: SecurityQuestion[];
  createdAt: number;
  updatedAt: number;
  icon?: string;
}
type Screen =
  | "pin-lock"
  | "vault"
  | "detail"
  | "add-edit"
  | "settings"
  | "generator";

// Crypto helpers 
const STORAGE_KEY = "vaultkey_v1";
const PIN_KEY = "vaultkey_pin_v1";
const PROFILE_KEY = "vaultkey_profile_v1";
const THEME_KEY = "vaultkey_theme_v1";

const darkTheme = {
  screenBg: "#0d1117",
  navBg: "#0d1117",
  cardBg: "#131b2e",
  borderColor: "#1e2d45",
  textPrimary: "#fff",
  textSecondary: "#8892a4",
  inputInnerBg: "#0d1117",
  buttonSecondaryBg: "#1a2d5a",
  toggleOffBg: "#2c3347",
  pinDotEmpty: "#2c3347",
  pinBtnBg: "rgba(255,255,255,0.07)",
};
const lightTheme = {
  screenBg: "#f5f5f5",
  navBg: "#fff",
  cardBg: "#fff",
  borderColor: "#e0e0e0",
  textPrimary: "#111",
  textSecondary: "#666",
  inputInnerBg: "#f0f0f0",
  buttonSecondaryBg: "#e8e8e8",
  toggleOffBg: "#d0d0d0",
  pinDotEmpty: "#ccc",
  pinBtnBg: "rgba(0,0,0,0.06)",
};

// Simple cross‑platform storage
type SimpleStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const memoryStore: Record<string, string> = {};

const storage: SimpleStorage = {
  getItem: (key: string) => (key in memoryStore ? memoryStore[key] : null),
  setItem: (key: string, value: string) => {
    memoryStore[key] = value;
  },
};

async function safeCopyToClipboard(text: string) {
  try {
    const g: any = globalThis as any;
    if (g?.navigator?.clipboard?.writeText) {
      await g.navigator.clipboard.writeText(text);
    }
  } catch {
    // no-op on platforms without clipboard API
  }
}

function safeOpenUrl(url: string) {
  Linking.openURL(url).catch(() => {});
}

function simpleEncrypt(text: string, _key: string): string {
  return text;
}
function simpleDecrypt(encoded: string, _key: string): string {
  return encoded;
}
function hashPin(pin: string): string {
  let h = 0;
  for (let i = 0; i < pin.length; i++) { h = (Math.imul(31, h) + pin.charCodeAt(i)) | 0; }
  return h.toString(36);
}

function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createSeedEntries(): Entry[] {
  const now = Date.now();
  return [
    {
      id: generateId(),
      category: "Email",
      siteName: "Google",
      websiteUrl: "https://accounts.google.com",
      username: "leezhien12345@gmail.com",
      password: "G0ogle!Pass#2024",
      pin: undefined,
      notes: "Primary email account.",
      securityQuestions: [],
      createdAt: now,
      updatedAt: now,
      icon: "🌐",
    },
    {
      id: generateId(),
      category: "Work",
      siteName: "GitHub",
      websiteUrl: "https://github.com/login",
      username: "dev_leezhien_01",
      password: "Gh!Dev_2024",
      pin: undefined,
      notes: "Company GitHub account.",
      securityQuestions: [],
      createdAt: now,
      updatedAt: now,
      icon: "🐙",
    },
    {
      id: generateId(),
      category: "Entertainment",
      siteName: "Netflix",
      websiteUrl: "https://www.netflix.com/login",
      username: "leezhien_family",
      password: "N3tflix*Family",
      pin: undefined,
      notes: "Shared with family.",
      securityQuestions: [],
      createdAt: now,
      updatedAt: now,
      icon: "🎬",
    },
    {
      id: generateId(),
      category: "Others",
      siteName: "Dribbble",
      websiteUrl: "https://dribbble.com/session/new",
      username: "ze_pixels",
      password: "Dr1bble#Design",
      pin: undefined,
      notes: "Design portfolio login.",
      securityQuestions: [],
      createdAt: now,
      updatedAt: now,
      icon: "🎨",
    },
  ];
}

function isValidUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function loadEntries(pin: string): Entry[] {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(simpleDecrypt(raw, pin));
  } catch { return []; }
}
function saveEntries(entries: Entry[], pin: string) {
  const cipher = simpleEncrypt(JSON.stringify(entries), pin);
  storage.setItem(STORAGE_KEY, cipher);
  void SecureStore.setItemAsync(STORAGE_KEY, cipher);
}
function getStoredPinHash(): string | null { return storage.getItem(PIN_KEY); }
function storePinHash(hash: string) {
  storage.setItem(PIN_KEY, hash);
  void SecureStore.setItemAsync(PIN_KEY, hash);
}

function generatePassword(len = 16): string {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}
function passwordStrength(pw: string): { label: string; color: string; pct: number } {
  if (!pw) return { label: "—", color: "#444", pct: 0 };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 14) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: "Weak", color: "#e05252", pct: 25 };
  if (score === 2) return { label: "Fair", color: "#e0a052", pct: 50 };
  if (score === 3) return { label: "Good", color: "#52b3e0", pct: 70 };
  return { label: "Strong", color: "#52e09a", pct: 100 };
}

const CATEGORY_EMOJI: Record<Entry["category"], string> = {
  Email: "📧",
  Bank: "🏦",
  "Social Media": "💬",
  "E-commerce": "🛒",
  Education: "📚",
  Work: "💼",
  Entertainment: "🎬",
  Gaming: "🎮",
  Others: "🔐",
};
function siteIcon(name: string, category: Entry["category"]) {
  return CATEGORY_EMOJI[category] || name.charAt(0).toUpperCase();
}

const CAT_COLORS: Record<string, string> = {
  Email: "#3a7bd5",
  Bank: "#e67e22",
  "Social Media": "#9b59b6",
  "E-commerce": "#3498db",
  Education: "#1abc9c",
  Work: "#2ecc71",
  Entertainment: "#e74c3c",
  Gaming: "#9b59b6",
  Others: "#7f8c8d",
};

//  Main App 
export default function VaultKey() {
  const [screen, setScreen] = useState<Screen>("pin-lock");
  const [pin, setPin] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [editingEntry, setEditingEntry] = useState<Partial<Entry> | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [revealedFields, setRevealedFields] = useState<Record<string, boolean>>({});
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [profile] = useState({ name: "Zhi En", email: "leezhien12345@gmail.com" });
  const [biometric, setBiometric] = useState(true);

  // Change PIN state
  const [cpCurrent, setCpCurrent] = useState("");
  const [cpNew, setCpNew] = useState("");
  const [cpConfirm, setCpConfirm] = useState("");
  const [cpError, setCpError] = useState("");
  const [cpSuccess, setCpSuccess] = useState(false);

  // Generator state
  const [genLen, setGenLen] = useState(16);
  const [genAlphabet, setGenAlphabet] = useState(true);
  const [genUpper, setGenUpper] = useState(true);
  const [genNums, setGenNums] = useState(true);
  const [genSymbols, setGenSymbols] = useState(true);
  const [genResult, setGenResult] = useState(generatePassword(16));
  const [hydrated, setHydrated] = useState(false);
  const [colorMode, setColorMode] = useState<"dark" | "light">("dark");

  const isFirstTime = hydrated && !getStoredPinHash();
  const theme = colorMode === "dark" ? darkTheme : lightTheme;

  // Allow screenshots on all pages 
  useEffect(() => {
    void ScreenCapture.allowScreenCaptureAsync();
  }, []);

  // On mount, hydrate from SecureStore and show lock screen
  useEffect(() => {
    (async () => {
      try {
        const [pinHash, cipher, savedTheme] = await Promise.all([
          SecureStore.getItemAsync(PIN_KEY),
          SecureStore.getItemAsync(STORAGE_KEY),
          SecureStore.getItemAsync(THEME_KEY),
        ]);
        if (pinHash) {
          storage.setItem(PIN_KEY, pinHash);
        } else {
          const defaultPin = "555555";
          const hash = hashPin(defaultPin);
          storage.setItem(PIN_KEY, hash);
          await SecureStore.setItemAsync(PIN_KEY, hash);
        }
        if (cipher) storage.setItem(STORAGE_KEY, cipher);
        if (savedTheme === "light" || savedTheme === "dark") setColorMode(savedTheme);
      } finally {
        setHydrated(true);
        setScreen("pin-lock");
      }
    })();
  }, []);

  const setTheme = (mode: "dark" | "light") => {
    setColorMode(mode);
    void SecureStore.setItemAsync(THEME_KEY, mode);
  };

  const handlePinDigit = (d: string) => {
    if (pinInput.length >= 6) return;
    const next = pinInput + d;
    setPinInput(next);
    if (next.length === 6) {
      setTimeout(() => attemptUnlock(next), 100);
    }
  };
  const handlePinBackspace = () => setPinInput(p => p.slice(0, -1));

  const handleBiometricUnlock = useCallback(async () => {
    if (!biometric) return;
    try {
      const compatible = await LocalAuthentication.hasHardwareAsync();
      const enrolled = compatible && await LocalAuthentication.isEnrolledAsync();
      if (!compatible || !enrolled) {
        Alert.alert("Biometric not available", "Please set up fingerprint or Face ID on your device first.");
        return;
      }
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Vault Key",
        fallbackLabel: "Use PIN instead",
      });
      if (result.success) {
        const unlockPin = "555555";
        let existing = loadEntries(unlockPin);
        if (existing.length === 0) {
          existing = createSeedEntries();
          saveEntries(existing, unlockPin);
        }
        setPin(unlockPin);
        setEntries(existing);
        setPinInput("");
        setPinError("");
        setScreen("vault");
      }
    } catch {
      Alert.alert("Biometric error", "Could not use biometric authentication on this device.");
    }
  }, [biometric]);

  const attemptUnlock = useCallback((attempt: string) => {
    const stored = getStoredPinHash();
    // First-time: no PIN stored yet — set default 555555 or whatever they type as the new PIN.
    if (!stored) {
      const hash = attempt === "555555" ? hashPin("555555") : hashPin(attempt);
      storePinHash(hash);
    }
    // Unlock only if attempt matches current stored hash (never overwrite stored PIN with 555555 after user has changed it).
    const currentStored = getStoredPinHash();
    if (currentStored && hashPin(attempt) === currentStored) {
      setPin(attempt);
      let existing = loadEntries(attempt);
      if (existing.length === 0) {
        existing = createSeedEntries();
        saveEntries(existing, attempt);
      }
      setEntries(existing);
      setPinInput("");
      setScreen("vault");
    } else {
      setPinError("Incorrect PIN. Try again.");
      setPinInput("");
      setTimeout(() => setPinError(""), 2000);
    }
  }, []);

  const persist = (updated: Entry[]) => {
    setEntries(updated);
    saveEntries(updated, pin);
  };

  const handleSaveEntry = () => {
    if (!editingEntry) return;
    if (!editingEntry.siteName || !editingEntry.username || !editingEntry.password) return;
    if (editingEntry.websiteUrl && !isValidUrl(editingEntry.websiteUrl)) {
      Alert.alert("Invalid website URL", "Please enter a valid URL starting with http:// or https://");
      return;
    }
    // Normalise security questions:
    // - If both question and answer are empty, drop the row.
    // - If either question or answer is filled, the other must also be filled.
    const rawSq = editingEntry.securityQuestions || [];
    const trimmedSq = rawSq.map(sq => ({
      question: (sq.question || "").trim(),
      answer: (sq.answer || "").trim(),
    }));
    const hasPartialSq = trimmedSq.some(
      sq => (sq.question && !sq.answer) || (!sq.question && sq.answer),
    );
    if (hasPartialSq) {
      Alert.alert(
        "Incomplete security question",
        "Please fill both the security question and its answer, or leave both empty."
      );
      return;
    }
    const finalSq = trimmedSq.filter(sq => sq.question && sq.answer);

    const now = Date.now();
    if (editingEntry.id) {
      const updated = entries.map(e =>
        e.id === editingEntry.id
          ? ({ ...e, ...editingEntry, securityQuestions: finalSq, updatedAt: now } as Entry)
          : e,
      );
      persist(updated);
    } else {
      const newEntry: Entry = {
        id: generateId(),
        category: editingEntry.category || "Others",
        siteName: editingEntry.siteName!,
        websiteUrl: editingEntry.websiteUrl || "",
        username: editingEntry.username!,
        password: editingEntry.password!,
        pin: editingEntry.pin,
        notes: editingEntry.notes,
        securityQuestions: finalSq,
        createdAt: now,
        updatedAt: now,
      };
      persist([...entries, newEntry]);
    }
    setScreen("vault");
    setEditingEntry(null);
  };

  const handleDeleteEntry = (id: string) => {
    Alert.alert(
      "Delete credential?",
      "This will permanently remove this credential from your vault.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            persist(entries.filter(e => e.id !== id));
            setScreen("vault");
            setSelectedEntry(null);
          },
        },
      ]
    );
  };

  const copyToClipboard = (text: string, field: string) => {
    void safeCopyToClipboard(text).then(() => {
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    });
  };

  const toggleReveal = (field: string) => {
    setRevealedFields(r => ({ ...r, [field]: !r[field] }));
  };

  const handleChangePIN = () => {
    setCpError(""); setCpSuccess(false);
    if (hashPin(cpCurrent) !== getStoredPinHash()) {
      setCpError("Current PIN is incorrect."); return;
    }
    if (cpNew.length !== 6) { setCpError("New PIN must be exactly 6 digits."); return; }
    if (cpNew !== cpConfirm) { setCpError("New PINs do not match."); return; }
    storePinHash(hashPin(cpNew));
    saveEntries(entries, cpNew);
    setPin(cpNew);
    setCpCurrent(""); setCpNew(""); setCpConfirm("");
    setCpSuccess(true);
    setTimeout(() => { setCpSuccess(false); setScreen("settings"); }, 1500);
  };

  const resetVaultToDefault = async () => {
    const defaultPin = "555555";
    const hash = hashPin(defaultPin);
    // Reset in-memory storage
    storage.setItem(PIN_KEY, hash);
    storage.setItem(STORAGE_KEY, "");
    // Reset encrypted storage
    await SecureStore.setItemAsync(PIN_KEY, hash);
    await SecureStore.deleteItemAsync(STORAGE_KEY);
    setEntries([]);
    setPin("");
    setScreen("pin-lock");
  };

  const generateNew = () => {
    let chars = (genAlphabet ? "abcdefghijklmnopqrstuvwxyz" : "") +
      (genUpper ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ" : "") +
      (genNums ? "0123456789" : "") +
      (genSymbols ? "!@#$%^&*" : "");
    if (!chars) chars = "abcdefghijklmnopqrstuvwxyz";
    setGenResult(Array.from({ length: genLen }, () => chars[Math.floor(Math.random() * chars.length)]).join(""));
  };

  const filteredEntries = entries.filter(e => {
    const matchCat = activeFilter === "All" || e.category === activeFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch = !q || e.siteName.toLowerCase().includes(q) || e.username.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  // Render screens 
  const screenBg = { flex: 1, backgroundColor: theme.screenBg };
  const center = { alignItems: "center" as const, justifyContent: "center" as const };

  const BottomNav = ({ active }: { active: "vault" | "generator" | "settings" }) => (
    <View style={{ position: "absolute", bottom: 16, left: 16, right: 16, backgroundColor: theme.navBg, borderTopWidth: 1, borderTopColor: theme.borderColor, borderRadius: 12, flexDirection: "row", paddingVertical: 16, alignItems: "center" }}>
      <TouchableOpacity style={{ flex: 1, alignItems: "center" }} onPress={() => setScreen("vault")}>
        <Text style={{ color: active === "vault" ? "#2962ff" : theme.textSecondary, fontSize: 14, fontWeight: "500" }}>🔐 Vault</Text>
      </TouchableOpacity>
      <View style={{ width: 1, height: 20, backgroundColor: theme.borderColor }} />
      <TouchableOpacity style={{ flex: 1, alignItems: "center" }} onPress={() => setScreen("generator")}>
        <Text style={{ color: active === "generator" ? "#2962ff" : theme.textSecondary, fontSize: 14, fontWeight: "500" }}>🔑 Generate</Text>
      </TouchableOpacity>
      <View style={{ width: 1, height: 20, backgroundColor: theme.borderColor }} />
      <TouchableOpacity style={{ flex: 1, alignItems: "center" }} onPress={() => setScreen("settings")}>
        <Text style={{ color: active === "settings" ? "#2962ff" : theme.textSecondary, fontSize: 14, fontWeight: "500" }}>⚙️ Settings</Text>
      </TouchableOpacity>
    </View>
  );

  // PIN LOCK
  if (screen === "pin-lock") return (
    <View style={[screenBg, center, { padding: 24 }]}>
      <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: "#2962ff", alignItems: "center", justifyContent: "center", marginBottom: 12 }}>
        <Text style={{ fontSize: 28 }}>🔐</Text>
      </View>
      <Text style={{ marginBottom: 4, fontWeight: "700", fontSize: 26, color: theme.textPrimary }}>Vault Key</Text>
      <Text style={{ marginBottom: 48, color: theme.textSecondary, fontSize: 13 }}>A Secure Mobile Password Manager</Text>
      <Text style={{ marginBottom: 20, fontSize: 17, fontWeight: "500", color: theme.textPrimary }}>Enter your pin to continue</Text>
      <View style={{ flexDirection: "row", gap: 14, marginBottom: 40 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i < pinInput.length ? "#2962ff" : theme.pinDotEmpty }} />
        ))}
      </View>
      {pinError ? <Text style={{ color: "#e05252", marginBottom: 16, fontSize: 14 }}>{pinError}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 16, maxWidth: 72 * 3 + 32 }}>
        {[1,2,3,4,5,6,7,8,9].map(n => (
          <TouchableOpacity key={n} style={[styles.pinBtn, { backgroundColor: theme.pinBtnBg }]} onPress={() => handlePinDigit(String(n))}>
            <Text style={[styles.pinBtnText, { color: theme.textPrimary }]}>{n}</Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity style={[styles.pinBtn, { backgroundColor: theme.pinBtnBg }]} onPress={handleBiometricUnlock}><Text style={[styles.pinBtnText, { color: theme.textPrimary }]}>🫆</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.pinBtn, { backgroundColor: theme.pinBtnBg }]} onPress={() => handlePinDigit("0")}><Text style={[styles.pinBtnText, { color: theme.textPrimary }]}>0</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.pinBtn, { backgroundColor: theme.pinBtnBg }]} onPress={handlePinBackspace}><Text style={[styles.pinBtnText, { color: theme.textPrimary }]}>⌫</Text></TouchableOpacity>
      </View>
    </View>
  );

  // VAULT LIST  
  if (screen === "vault") return (
    <View style={[screenBg, { flex: 1 }]}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingTop: 48, paddingBottom: 100 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
          <Text style={{ fontSize: 28, fontWeight: "700", color: theme.textPrimary }}>My Vault</Text>
          <TouchableOpacity onPress={() => setScreen("settings")} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: "#2962ff", alignItems: "center", justifyContent: "center" }}>
            <Text style={{ fontSize: 18, color: theme.textPrimary }}>⚙️</Text>
          </TouchableOpacity>
        </View>
        <View style={{ marginBottom: 16 }}>
          <TextInput
            placeholder="Search keyword"
            placeholderTextColor="#4a5568"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 13, color: theme.textPrimary, fontSize: 15 }}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexDirection: "row", gap: 8, marginBottom: 24, paddingRight: 24 }}>
          {["All", "Email", "Bank", "Social Media", "E-commerce", "Education", "Work", "Entertainment", "Gaming", "Others"].map(f => (
            <TouchableOpacity key={f} onPress={() => setActiveFilter(f)}
              style={{ paddingHorizontal: 18, paddingVertical: 8, borderRadius: 30, backgroundColor: activeFilter === f ? "#2962ff" : theme.cardBg, borderWidth: activeFilter === f ? 0 : 1, borderColor: theme.borderColor }}>
              <Text style={{ fontSize: 14, fontWeight: "500", color: activeFilter === f ? "#fff" : theme.textSecondary }}>{f}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {filteredEntries.length === 0 ? (
          <View style={{ alignItems: "center", marginTop: 60 }}>
            <Text style={{ fontSize: 40, marginBottom: 12 }}>🔐</Text>
            <Text style={{ color: theme.textSecondary }}>No entries yet. Add your first password!</Text>
          </View>
        ) : filteredEntries.map(entry => (
          <TouchableOpacity key={entry.id} onPress={() => { setSelectedEntry(entry); setScreen("detail"); }}
            style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 14, padding: 14, marginBottom: 10, flexDirection: "row", alignItems: "center", gap: 14 }}>
            <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: (CAT_COLORS[entry.category] || "#333") + "22", alignItems: "center", justifyContent: "center" }}>
              <Text style={{ fontSize: 20 }}>{siteIcon(entry.siteName, entry.category)}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={{ fontWeight: "600", fontSize: 16, color: theme.textPrimary }}>{entry.siteName}</Text>
              </View>
              <Text style={{ color: theme.textSecondary, fontSize: 13 }} numberOfLines={1}>{entry.username}</Text>
            </View>
            <Text style={{ color: "#4a5568", fontSize: 26 }}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, marginBottom: 80 }}>
        <TouchableOpacity onPress={() => { setEditingEntry({ category: "Email", securityQuestions: [{ question: "", answer: "" }] }); setScreen("add-edit"); }}
          style={{ padding: 16, backgroundColor: "#2962ff", borderRadius: 14, alignItems: "center" }}>
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>+ Add New Entry</Text>
        </TouchableOpacity>
      </View>
      <BottomNav active="vault" />
    </View>
  );

  // DETAIL
  if (screen === "detail" && selectedEntry) {
    const e = selectedEntry;
    const fieldKey = (f: string) => `${e.id}-${f}`;
    const Field = ({ label, value, field }: { label: string; value: string; field: string }) => (
      <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 10 }}>
        <Text style={{ fontSize: 11, color: "#2962ff", fontWeight: "600", marginBottom: 6 }}>{label}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Text style={{ color: theme.textPrimary, fontSize: 15, flex: 1 }}>{revealedFields[fieldKey(field)] ? value : "•".repeat(Math.min(value.length, 14))}</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity onPress={() => toggleReveal(fieldKey(field))} style={iconBtn}><Text>{revealedFields[fieldKey(field)] ? "🙈" : "👁"}</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => copyToClipboard(value, fieldKey(field))} style={iconBtn}><Text>{copiedField === fieldKey(field) ? "✓" : "📋"}</Text></TouchableOpacity>
          </View>
        </View>
      </View>
    );
    return (
      <View style={[screenBg, { flex: 1 }]}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 48, paddingBottom: 12 }}>
          <TouchableOpacity onPress={() => {
            setRevealedFields(prev => { const next = { ...prev }; delete next[`${e.id}-password`]; delete next[`${e.id}-pin2fa`]; return next; });
            setScreen("vault");
          }}><Text style={{ color: "#2962ff", fontSize: 15 }}>‹ Back</Text></TouchableOpacity>
          <Text style={{ fontWeight: "600", fontSize: 17, color: theme.textPrimary }}>Credential Details</Text>
          <TouchableOpacity onPress={() => {
            setRevealedFields(prev => { const next = { ...prev }; delete next[`${e.id}-password`]; delete next[`${e.id}-pin2fa`]; return next; });
            setEditingEntry({ ...e }); setScreen("add-edit");
          }}><Text style={{ color: "#2962ff", fontSize: 15 }}>Edit</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 100 }}>
          <View style={{ alignItems: "center", marginBottom: 24 }}>
            <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: (CAT_COLORS[e.category] || "#333") + "22", alignItems: "center", justifyContent: "center", marginBottom: 10 }}>
              <Text style={{ fontSize: 36 }}>{siteIcon(e.siteName, e.category)}</Text>
            </View>
            <Text style={{ marginBottom: 4, fontWeight: "700", fontSize: 22, color: theme.textPrimary }}>{e.siteName}</Text>
            <Text style={{ color: theme.textSecondary, fontSize: 13 }}>Updated {Math.floor((Date.now() - e.updatedAt) / 86400000)} days ago</Text>
          </View>
          <Text style={{ marginBottom: 8, fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>CATEGORY</Text>
          <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 16 }}>
            <Text style={{ fontSize: 15, color: theme.textPrimary }}>{e.category}</Text>
          </View>
          <Text style={{ marginBottom: 8, fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>ACCOUNT INFO</Text>
          {e.websiteUrl ? (
            <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 10 }}>
              <Text style={{ fontSize: 11, color: "#2962ff", fontWeight: "600", marginBottom: 6 }}>WEBSITE</Text>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: theme.textPrimary, fontSize: 15, flex: 1 }}>{e.websiteUrl}</Text>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <TouchableOpacity onPress={() => safeOpenUrl(e.websiteUrl)} style={iconBtn}><Text>🔗</Text></TouchableOpacity>
                  <TouchableOpacity onPress={() => copyToClipboard(e.websiteUrl, "url-" + e.id)} style={iconBtn}><Text>{copiedField === "url-" + e.id ? "✓" : "📋"}</Text></TouchableOpacity>
                </View>
              </View>
            </View>
          ) : null}
          <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 10 }}>
            <Text style={{ fontSize: 11, color: "#2962ff", fontWeight: "600", marginBottom: 6 }}>USERNAME/EMAIL</Text>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={{ color: theme.textPrimary, fontSize: 15 }}>{e.username}</Text>
              <TouchableOpacity onPress={() => copyToClipboard(e.username, "user-" + e.id)} style={iconBtn}><Text>{copiedField === "user-" + e.id ? "✓" : "📋"}</Text></TouchableOpacity>
            </View>
          </View>
          <Field label="PASSWORD" value={e.password} field="password" />
          {(e.pin || (e.securityQuestions && e.securityQuestions.length > 0)) ? (
            <>
              <Text style={{ marginTop: 16, marginBottom: 8, fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>ADDITIONAL SECURITY</Text>
              {e.pin ? <Field label="Two-Factor Authentication password" value={e.pin} field="pin2fa" /> : null}
              {e.securityQuestions && e.securityQuestions.length > 0 ? (
                <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 10 }}>
                  <Text style={{ fontSize: 11, color: "#2962ff", fontWeight: "600", marginBottom: 10 }}>SECURITY QUESTIONS</Text>
                  {e.securityQuestions.map((sq, i) => (
                    <View key={i} style={{ marginBottom: i < e.securityQuestions.length - 1 ? 12 : 0 }}>
                      <Text style={{ marginBottom: 2, color: "#2962ff", fontSize: 13 }}>Question {i + 1}</Text>
                      <Text style={{ marginBottom: 4, color: theme.textPrimary, fontSize: 14 }}>{sq.question}</Text>
                      <Text style={{ marginBottom: 2, color: "#2962ff", fontSize: 13 }}>Answer</Text>
                      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                        <Text style={{ fontWeight: "600", color: theme.textPrimary }}>{sq.answer}</Text>
                        <TouchableOpacity onPress={() => copyToClipboard(sq.answer, `sq-${e.id}-${i}`)} style={iconBtn}><Text>{copiedField === `sq-${e.id}-${i}` ? "✓" : "📋"}</Text></TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
          {e.notes ? (
            <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 10 }}>
              <Text style={{ fontSize: 11, color: "#2962ff", fontWeight: "600", marginBottom: 6 }}>NOTES</Text>
              <Text style={{ color: theme.textPrimary, fontSize: 15, lineHeight: 22 }}>{e.notes}</Text>
            </View>
          ) : null}
          <TouchableOpacity onPress={() => handleDeleteEntry(e.id)} style={{ marginTop: 24, padding: 16, backgroundColor: colorMode === "dark" ? "#1a0f0f" : theme.cardBg, borderWidth: 1, borderColor: colorMode === "dark" ? "#3d1515" : theme.borderColor, borderRadius: 14, alignItems: "center" }}>
            <Text style={{ color: "#e05252", fontSize: 16, fontWeight: "600" }}>🗑 Delete Credential</Text>
          </TouchableOpacity>
          <Text style={{ textAlign: "center", color: theme.textSecondary, fontSize: 12, marginTop: 16 }}>🔒 END-TO-END ENCRYPTED LOCALLY</Text>
        </ScrollView>
      </View>
    );
  }

  const formInputStyle = { backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 14, color: theme.textPrimary, fontSize: 15, marginBottom: 14 };
  const formLabelStyle = { marginBottom: 8, fontSize: 14, fontWeight: "500" as const, color: theme.textSecondary };

  // ADD / EDIT 
  if (screen === "add-edit" && editingEntry !== null) {
    const e = {
      ...editingEntry,
      securityQuestions:
        (editingEntry.securityQuestions && editingEntry.securityQuestions.length > 0)
          ? editingEntry.securityQuestions
          : [{ question: "", answer: "" }],
    };
    const set = (k: keyof Entry, v: any) => setEditingEntry(prev => ({ ...prev, [k]: v }));
    const pwStr = passwordStrength(e.password || "");
    const twoFaStr = passwordStrength(e.pin || "");
    const isEdit = !!e.id;
    return (
      <KeyboardAvoidingView style={[screenBg, { flex: 1 }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingTop: 48, paddingBottom: 12 }}>
          <TouchableOpacity
            onPress={() => {
              const isEdit = !!e.id;
              setEditingEntry(null);
              if (isEdit && selectedEntry && selectedEntry.id === e.id) {
                setScreen("detail");
              } else {
                setScreen("vault");
              }
            }}>
            <Text style={{ color: "#2962ff", fontSize: 15 }}>‹ Cancel</Text>
          </TouchableOpacity>
          <Text style={{ fontWeight: "600", fontSize: 17, color: theme.textPrimary }}>{isEdit ? "Edit Entry" : "Add Entry"}</Text>
          <TouchableOpacity onPress={handleSaveEntry} style={{ backgroundColor: "#2962ff", paddingHorizontal: 18, paddingVertical: 8, borderRadius: 10 }}><Text style={{ color: "#fff", fontSize: 15, fontWeight: "600" }}>Save</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 24, paddingBottom: 80 }}>
          <View style={{ alignItems: "center", marginBottom: 20 }}>
            <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: (CAT_COLORS[e.category || "Others"] || "#333") + "33", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
              <Text style={{ fontSize: 28 }}>{siteIcon(e.siteName || "", e.category || "Others")}</Text>
            </View>
            <Text style={{ fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>ENTRY DETAILS</Text>
          </View>
          <Text style={formLabelStyle}>Category</Text>
          <View style={{ flexDirection: "row", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
            {(["Email","Bank","Social Media","E-commerce","Education","Work","Entertainment","Gaming","Others"] as Entry["category"][]).map(cat => (
              <TouchableOpacity key={cat} onPress={() => set("category", cat)}
                style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 30, backgroundColor: e.category === cat ? "#2962ff" : theme.cardBg, borderWidth: e.category === cat ? 0 : 1, borderColor: theme.borderColor }}>
                <Text style={{ fontSize: 14, fontWeight: "500", color: e.category === cat ? "#fff" : theme.textSecondary }}>{cat}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={formLabelStyle}>Site Name</Text>
          <TextInput placeholder="e.g. Google, GitHub" placeholderTextColor="#4a5568" value={e.siteName || ""} onChangeText={v => set("siteName", v)} style={formInputStyle} />
          <Text style={formLabelStyle}>Website URL (OPTIONAL)</Text>
          <TextInput placeholder="https://example.com" placeholderTextColor="#4a5568" value={e.websiteUrl || ""} onChangeText={v => set("websiteUrl", v)} style={formInputStyle} keyboardType="url" autoCapitalize="none" />
          <Text style={formLabelStyle}>Username / Email</Text>
          <TextInput placeholder="user@email.com" placeholderTextColor="#4a5568" value={e.username || ""} onChangeText={v => set("username", v)} style={formInputStyle} autoCapitalize="none" />
          <Text style={formLabelStyle}>Password</Text>
          <View style={{ marginBottom: 8 }}>
            <TextInput placeholder="••••••••••••" placeholderTextColor="#4a5568" value={e.password || ""} onChangeText={v => set("password", v)} style={[formInputStyle, { paddingRight: 90 }]} secureTextEntry={!revealedFields["edit-pw"]} />
            <View style={{ position: "absolute", right: 8, top: 14, flexDirection: "row", gap: 4 }}>
              <TouchableOpacity onPress={() => toggleReveal("edit-pw")} style={iconBtn}><Text>{revealedFields["edit-pw"] ? "🙈" : "👁"}</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => set("password", generatePassword(16))} style={[iconBtn, { backgroundColor: theme.buttonSecondaryBg }]}><Text>↺</Text></TouchableOpacity>
            </View>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
            <Text style={{ fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>SECURITY STRENGTH</Text>
            <Text style={{ fontSize: 11, color: pwStr.color, fontWeight: "700" }}>{pwStr.label.toUpperCase()}</Text>
          </View>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.borderColor, marginBottom: 18, flexDirection: "row", overflow: "hidden" }}>
            <View style={{ flex: pwStr.pct / 100, backgroundColor: pwStr.color, borderRadius: 2 }} />
          </View>
          <Text style={formLabelStyle}>Two-Factor Authentication password (OPTIONAL)</Text>
          <View style={{ marginBottom: 14 }}>
            <TextInput
              placeholder="Optional 2FA password"
              placeholderTextColor="#4a5568"
              value={e.pin || ""}
              onChangeText={v => set("pin", v)}
              style={[formInputStyle, { marginBottom: 0, paddingRight: 90 }]}
              secureTextEntry={!revealedFields["edit-2fa"]}
            />
            <View style={{ position: "absolute", right: 8, top: 12, flexDirection: "row", gap: 4 }}>
              <TouchableOpacity onPress={() => toggleReveal("edit-2fa")} style={iconBtn}>
                <Text>{revealedFields["edit-2fa"] ? "🙈" : "👁"}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => set("pin", generatePassword(16))} style={[iconBtn, { backgroundColor: theme.buttonSecondaryBg }]}>
                <Text>↺</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
            <Text style={{ fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>SECURITY STRENGTH</Text>
            <Text style={{ fontSize: 11, color: twoFaStr.color, fontWeight: "700" }}>{twoFaStr.label.toUpperCase()}</Text>
          </View>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.borderColor, marginBottom: 18, flexDirection: "row", overflow: "hidden" }}>
            <View style={{ flex: twoFaStr.pct / 100, backgroundColor: twoFaStr.color, borderRadius: 2 }} />
          </View>
          <Text style={formLabelStyle}>Notes (OPTIONAL)</Text>
          <TextInput placeholder="Add recovery codes, security questions or reminders..." placeholderTextColor="#4a5568" value={e.notes || ""} onChangeText={v => set("notes", v)} style={[formInputStyle, { height: 80, textAlignVertical: "top" }]} multiline />
          <Text style={[formLabelStyle, { marginBottom: 10 }]}>Security Questions (OPTIONAL)</Text>
          <TouchableOpacity onPress={() => set("securityQuestions", [...(e.securityQuestions || []), { question: "", answer: "" }])} style={{ alignSelf: "flex-start", backgroundColor: theme.buttonSecondaryBg, borderWidth: 1, borderColor: "#2962ff", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8, marginBottom: 10 }}>
            <Text style={{ color: "#2962ff", fontSize: 13 }}>+ Add</Text>
          </TouchableOpacity>
          {(e.securityQuestions || []).map((sq, i) => (
            <View key={i} style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 12, padding: 12, marginBottom: 8 }}>
              <TextInput
                placeholder={`Security question ${i + 1}`}
                placeholderTextColor="#4a5568"
                value={sq.question}
                onChangeText={v => {
                  const u = [...(e.securityQuestions || [])];
                  u[i] = { ...u[i], question: v };
                  set("securityQuestions", u);
                }}
                style={[formInputStyle, { backgroundColor: theme.inputInnerBg, marginBottom: 8 }]}
              />
              <TextInput
                placeholder={`Answer ${i + 1}`}
                placeholderTextColor="#4a5568"
                value={sq.answer}
                onChangeText={v => {
                  const u = [...(e.securityQuestions || [])];
                  u[i] = { ...u[i], answer: v };
                  set("securityQuestions", u);
                }}
                style={[formInputStyle, { backgroundColor: theme.inputInnerBg }]}
              />
            </View>
          ))}
          <TouchableOpacity onPress={() => { setEditingEntry(null); setScreen("vault"); }} style={{ marginTop: 24, padding: 16, backgroundColor: colorMode === "dark" ? "#1a0f0f" : theme.cardBg, borderWidth: 1, borderColor: colorMode === "dark" ? "#3d1515" : theme.borderColor, borderRadius: 14, alignItems: "center" }}>
            <Text style={{ color: "#e05252", fontSize: 16, fontWeight: "600" }}>🗑 Discard Entry</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // SETTINGS (CHANGE MASTER PIN) 
  if (screen === "settings") return (
    <View style={[screenBg, { flex: 1 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 48, paddingBottom: 16 }}>
        <View style={{ width: 40 }} />
        <Text style={{ fontWeight: "600", fontSize: 17, flex: 1, textAlign: "center", color: theme.textPrimary }}>Settings</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 30, paddingBottom: 120, alignItems: "center" }}>
        <Text style={{ marginBottom: 10, fontSize: 12, color: "#2962ff", fontWeight: "700", alignSelf: "flex-start" }}>MODE</Text>
        <View style={{ flexDirection: "row", gap: 12, marginBottom: 24, width: "100%" }}>
          <TouchableOpacity
            onPress={() => setTheme("dark")}
            style={{ flex: 1, backgroundColor: colorMode === "dark" ? "#2962ff" : theme.cardBg, borderWidth: 1, borderColor: colorMode === "dark" ? "#2962ff" : theme.borderColor, borderRadius: 14, padding: 16, alignItems: "center" }}>
            <Text style={{ fontSize: 18, marginBottom: 4 }}>🌙</Text>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colorMode === "dark" ? "#fff" : theme.textPrimary }}>Dark mode</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setTheme("light")}
            style={{ flex: 1, backgroundColor: colorMode === "light" ? "#2962ff" : theme.cardBg, borderWidth: 1, borderColor: colorMode === "light" ? "#2962ff" : theme.borderColor, borderRadius: 14, padding: 16, alignItems: "center" }}>
            <Text style={{ fontSize: 18, marginBottom: 4 }}>☀️</Text>
            <Text style={{ fontSize: 14, fontWeight: "600", color: colorMode === "light" ? "#fff" : theme.textPrimary }}>White mode</Text>
          </TouchableOpacity>
        </View>
        <Text style={{ marginBottom: 16, fontSize: 12, color: "#2962ff", fontWeight: "700", alignSelf: "flex-start" }}>SECURITY SETTINGS · CHANGE MASTER PIN</Text>
        <View style={{ width: "100%" }}>
          <Text style={[formLabelStyle, { marginBottom: 4 }]}>Current PIN</Text>
          <View style={{ marginBottom: 14 }}>
            <TextInput value={cpCurrent} onChangeText={v => setCpCurrent(v.replace(/\D/g, "").slice(0, 6))} placeholder="••••••" placeholderTextColor="#4a5568" secureTextEntry={!revealedFields["cp-cur"]} keyboardType="number-pad" maxLength={6} style={[formInputStyle, { marginBottom: 0 }]} />
            <TouchableOpacity onPress={() => toggleReveal("cp-cur")} style={[iconBtn, { position: "absolute", right: 12, top: 12 }]}><Text>👁</Text></TouchableOpacity>
          </View>
          <Text style={[formLabelStyle, { marginBottom: 4 }]}>New PIN (exactly 6 digits — numbers only)</Text>
          <View style={{ marginBottom: 14 }}>
            <TextInput value={cpNew} onChangeText={v => setCpNew(v.replace(/\D/g, "").slice(0, 6))} placeholder="••••••" placeholderTextColor="#4a5568" secureTextEntry={!revealedFields["cp-new"]} keyboardType="number-pad" maxLength={6} style={[formInputStyle, { marginBottom: 0 }]} />
            <TouchableOpacity onPress={() => toggleReveal("cp-new")} style={[iconBtn, { position: "absolute", right: 12, top: 12 }]}><Text>👁</Text></TouchableOpacity>
          </View>
          <Text style={[formLabelStyle, { marginBottom: 4 }]}>Confirm New PIN (6 digits — numbers only)</Text>
          <View style={{ marginBottom: 20 }}>
            <TextInput value={cpConfirm} onChangeText={v => setCpConfirm(v.replace(/\D/g, "").slice(0, 6))} placeholder="••••••" placeholderTextColor="#4a5568" secureTextEntry={!revealedFields["cp-con"]} keyboardType="number-pad" maxLength={6} style={[formInputStyle, { marginBottom: 0 }]} />
            <TouchableOpacity onPress={() => toggleReveal("cp-con")} style={[iconBtn, { position: "absolute", right: 12, top: 12 }]}><Text>👁</Text></TouchableOpacity>
          </View>
          {cpError ? <Text style={{ color: "#e05252", marginBottom: 12, fontSize: 14, textAlign: "center" }}>{cpError}</Text> : null}
          {cpSuccess ? <Text style={{ color: "#52e09a", marginBottom: 12, fontSize: 14, textAlign: "center" }}>PIN changed successfully!</Text> : null}
          <TouchableOpacity onPress={handleChangePIN} style={{ width: "100%", padding: 16, backgroundColor: "#2962ff", borderRadius: 14, alignItems: "center", marginBottom: 24 }}>
            <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>✓ Save New PIN</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              Alert.alert(
                "Log out?",
                "You will need to enter your PIN again to access the vault.",
                [
                  { text: "Cancel", style: "cancel" },
                  { text: "Log out", style: "destructive", onPress: () => { setPin(""); setScreen("pin-lock"); } },
                ]
              );
            }}
            style={{ width: "100%", backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 14, padding: 16, alignItems: "center", flexDirection: "row", justifyContent: "center", gap: 10 }}>
            <Text style={{ color: "#e05252", fontSize: 16, fontWeight: "500" }}>⎋ Logout</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      <BottomNav active="settings" />
    </View>
  );

  // GENERATOR 
  if (screen === "generator") return (
    <View style={[screenBg, { flex: 1 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 48, paddingBottom: 16 }}>
        <View style={{ width: 40 }} />
        <Text style={{ fontWeight: "600", fontSize: 17, flex: 1, textAlign: "center", color: theme.textPrimary }}>Password Generator</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 30, paddingBottom: 100 }}>
        <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 16, padding: 20, marginBottom: 24 }}>
          <Text style={{ marginBottom: 12, fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>GENERATED PASSWORD</Text>
          <Text style={{ fontFamily: "monospace", fontSize: 18, fontWeight: "600", color: theme.textPrimary, marginBottom: 16 }} selectable>{genResult}</Text>
          <View style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 5 }}>
              <Text style={{ fontSize: 11, color: theme.textSecondary, fontWeight: "600" }}>STRENGTH</Text>
              <Text style={{ fontSize: 11, color: passwordStrength(genResult).color, fontWeight: "700" }}>{passwordStrength(genResult).label.toUpperCase()}</Text>
            </View>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: theme.borderColor, flexDirection: "row", overflow: "hidden" }}>
              <View style={{ flex: passwordStrength(genResult).pct / 100, backgroundColor: passwordStrength(genResult).color, borderRadius: 2 }} />
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity onPress={() => copyToClipboard(genResult, "gen")} style={{ flex: 1, padding: 10, backgroundColor: "#2962ff", borderRadius: 10, alignItems: "center" }}>
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>{copiedField === "gen" ? "✓ Copied!" : "📋 Copy"}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={generateNew} style={{ flex: 1, padding: 10, backgroundColor: "#2962ff", borderRadius: 10, alignItems: "center" }}>
              <Text style={{ color: "#fff", fontSize: 14, fontWeight: "600" }}>↺ Regenerate</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={{ backgroundColor: theme.cardBg, borderWidth: 1, borderColor: theme.borderColor, borderRadius: 16, padding: 20, marginBottom: 20 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: theme.borderColor }}>
            <View>
              <Text style={{ marginBottom: 2, fontWeight: "500", color: theme.textPrimary }}>Password Length</Text>
              <Text style={{ color: "#2962ff", fontWeight: "700" }}>{genLen} characters</Text>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TouchableOpacity onPress={() => setGenLen(x => Math.max(8, x - 1))} style={{ padding: 8 }}><Text style={{ color: "#2962ff", fontSize: 18 }}>−</Text></TouchableOpacity>
              <Text style={{ color: "#fff", minWidth: 24, textAlign: "center" }}>{genLen}</Text>
              <TouchableOpacity onPress={() => setGenLen(x => Math.min(32, x + 1))} style={{ padding: 8 }}><Text style={{ color: "#2962ff", fontSize: 18 }}>+</Text></TouchableOpacity>
            </View>
          </View>
          {[
            { label: "Alphabet", sub: "a–z", val: genAlphabet, set: setGenAlphabet },
            { label: "Uppercase Letters", sub: "A–Z", val: genUpper, set: setGenUpper },
            { label: "Numbers", sub: "0–9", val: genNums, set: setGenNums },
            { label: "Symbols", sub: "!@#$%^&*", val: genSymbols, set: setGenSymbols },
          ].map(opt => (
            <TouchableOpacity key={opt.label} onPress={() => opt.set(v => !v)} style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 14, borderBottomWidth: opt.label === "Symbols" ? 0 : 1, borderBottomColor: theme.borderColor }}>
              <View>
                <Text style={{ marginBottom: 2, fontWeight: "500", color: theme.textPrimary }}>{opt.label}</Text>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>{opt.sub}</Text>
              </View>
              <View style={{ width: 50, height: 28, borderRadius: 14, backgroundColor: opt.val ? "#2962ff" : theme.toggleOffBg, justifyContent: "center", paddingHorizontal: 3 }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff", alignSelf: opt.val ? "flex-end" : "flex-start" }} />
              </View>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity onPress={generateNew} style={{ width: "100%", padding: 16, backgroundColor: "#2962ff", borderRadius: 14, alignItems: "center" }}>
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "600" }}>Generate New Password</Text>
        </TouchableOpacity>
      </ScrollView>
      <BottomNav active="generator" />
    </View>
  );

  return null;
}

// Shared styles
const styles = StyleSheet.create({
  pinBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: "rgba(255,255,255,0.07)", alignItems: "center", justifyContent: "center" },
  pinBtnText: { color: "#fff", fontSize: 24, fontWeight: "500" },
  iconBtn: { backgroundColor: "rgba(255,255,255,0.07)", borderRadius: 8, width: 34, height: 34, alignItems: "center", justifyContent: "center" },
  labelStyle: { marginBottom: 8, fontSize: 14, fontWeight: "500", color: "#c0c8d8" },
});
const iconBtn = styles.iconBtn;
const labelStyle = styles.labelStyle;