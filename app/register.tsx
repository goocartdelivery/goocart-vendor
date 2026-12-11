import { useRef, useState } from "react";
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import * as Location from "expo-location";
import { Ionicons } from "@expo/vector-icons";
import { PublicGate } from "@/components/AuthGates";
import { PrimaryButton } from "@/components/PrimaryButton";
import { apiPostMultipart } from "@/services/apiClient";
import { AuthSession, useAuthStore } from "@/store/useAuthStore";
import { colors, radius, spacing, typography } from "@/theme";

type Coordinates = { latitude: number; longitude: number; capturedAt?: string };
type RegistrationResponse = AuthSession & { restaurant: { id: string; name: string; latitude: number; longitude: number } };

const isValidCoordinates = (latitude: number, longitude: number) =>
  Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && !(latitude === 0 && longitude === 0);

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Live location is taking too long. Enter the business coordinates manually instead.")), timeoutMs);
    promise.then(
      (value) => { clearTimeout(timeout); resolve(value); },
      (error) => { clearTimeout(timeout); reject(error); },
    );
  });
}

export default function RegisterScreen() {
  const insets = useSafeAreaInsets();
  const applyAuth = useAuthStore((s) => s.applyAuth);
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [locationMode, setLocationMode] = useState<"GPS" | "MANUAL">("GPS");
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [latitudeText, setLatitudeText] = useState("");
  const [longitudeText, setLongitudeText] = useState("");
  const [logoUri, setLogoUri] = useState("");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [locationBusy, setLocationBusy] = useState(false);
  const [error, setError] = useState("");
  const locationRequestId = useRef(0);

  const captureLocation = async () => {
    const requestId = ++locationRequestId.current;
    setError("");
    setLocationBusy(true);
    try {
      const result = await withTimeout((async () => {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (requestId !== locationRequestId.current) throw new Error("Location capture cancelled.");
        if (!permission.granted) throw new Error("Location access was not granted. Enter the business coordinates manually instead.");
        return Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      })(), 15_000);
      if (requestId !== locationRequestId.current) return;
      const next = { latitude: result.coords.latitude, longitude: result.coords.longitude, capturedAt: new Date().toISOString() };
      if (!isValidCoordinates(next.latitude, next.longitude)) throw new Error("Could not get a valid GPS location. Try again or enter coordinates manually.");
      setCoordinates(next);
      setLatitudeText(next.latitude.toFixed(6));
      setLongitudeText(next.longitude.toFixed(6));
    } catch (e) {
      if (requestId !== locationRequestId.current) return;
      // A timed-out native GPS promise may resolve later; invalidate it so it
      // cannot overwrite coordinates the vendor enters manually.
      locationRequestId.current += 1;
      setLocationBusy(false);
      setLocationMode("MANUAL");
      setCoordinates(null);
      setError(e instanceof Error ? e.message : "Could not capture location.");
    } finally {
      if (requestId === locationRequestId.current) setLocationBusy(false);
    }
  };

  const chooseLogo = async () => {
    setError("");
    if (Platform.OS !== "web") {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Allow photo access to choose your business logo.");
        return;
      }
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (result.canceled || !result.assets[0]) return;
    try {
      const processed = await ImageManipulator.manipulateAsync(result.assets[0].uri, [{ resize: { width: 1000 } }], { compress: 0.75, format: ImageManipulator.SaveFormat.JPEG });
      setLogoUri(processed.uri);
      setLogoFile(Platform.OS === "web" ? await (await fetch(processed.uri)).blob().then((blob) => new File([blob], "business-logo.jpg", { type: "image/jpeg" })) : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not process the business logo.");
    }
  };

  const submit = async () => {
    setError("");
    const latitude = locationMode === "GPS" ? coordinates?.latitude : Number(latitudeText.trim());
    const longitude = locationMode === "GPS" ? coordinates?.longitude : Number(longitudeText.trim());
    if (!ownerName.trim() || !businessName.trim() || !email.trim() || !phone.trim()) return setError("Complete the owner, business, phone, and email fields.");
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (!/^[6-9]\d{9}$/.test(phone.replace(/\D/g, ""))) return setError("Enter a valid 10-digit Indian mobile number.");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");
    if (!logoUri) return setError("Choose a business logo to continue.");
    if (latitude === undefined || longitude === undefined || !isValidCoordinates(latitude, longitude)) return setError(locationMode === "GPS" ? "Capture your live location before registering." : "Enter valid latitude and longitude for the business location.");
    if (locationMode === "GPS" && !coordinates?.capturedAt) return setError("Capture your live location again before registering.");

    setBusy(true);
    try {
      const form = new FormData();
      form.append("ownerName", ownerName.trim());
      form.append("businessName", businessName.trim());
      form.append("phone", phone.replace(/\D/g, ""));
      form.append("email", email.trim().toLowerCase());
      form.append("password", password);
      form.append("confirmPassword", confirmPassword);
      form.append("latitude", String(latitude));
      form.append("longitude", String(longitude));
      form.append("locationSource", locationMode);
      if (locationMode === "GPS" && coordinates?.capturedAt) form.append("gpsCapturedAt", coordinates.capturedAt);
      if (Platform.OS === "web") {
        if (!logoFile) throw new Error("Choose the business logo again to upload it.");
        form.append("file", logoFile);
      } else {
        form.append("file", { uri: logoUri, name: "business-logo.jpg", type: "image/jpeg" } as unknown as Blob);
      }
      const session = await apiPostMultipart<RegistrationResponse>("/api/v1/auth/vendor/register", form);
      await applyAuth(session);
      router.replace("/(tabs)/home");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create your vendor account.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicGate>
      <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.flex}>
          <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
            <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={20} color={colors.text} /><Text style={styles.backText}>Back</Text></Pressable>
            <Text style={typography.h1}>Register your business</Text>
            <Text style={styles.muted}>Create your owner account and add your restaurant or store location.</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Field label="Owner name" value={ownerName} onChangeText={setOwnerName} placeholder="Full name" />
            <Field label="Business name" value={businessName} onChangeText={setBusinessName} placeholder="Restaurant or store name" />
            <Field label="Mobile number" value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} placeholder="10-digit Indian mobile number" keyboardType="phone-pad" />
            <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" />
            <Field label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry />
            <Field label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Enter password again" secureTextEntry />

            <View style={styles.section}>
              <Text style={styles.label}>Business location</Text>
              <Text style={styles.muted}>Set the exact restaurant or store location used for customer distance and delivery estimates.</Text>
              <View style={styles.modeRow}>
                <ModeButton label="Use live location" active={locationMode === "GPS"} onPress={() => { locationRequestId.current += 1; setLocationBusy(false); setLocationMode("GPS"); setCoordinates(null); }} />
                <ModeButton label="Enter coordinates" active={locationMode === "MANUAL"} onPress={() => { locationRequestId.current += 1; setLocationBusy(false); setLocationMode("MANUAL"); setCoordinates(null); }} />
              </View>
              {locationMode === "GPS" ? (
                <View style={styles.section}>
                  <Text style={styles.muted}>Stand at the business location before capturing GPS. Location permission is requested only when you tap the button.</Text>
                  <PrimaryButton label={locationBusy ? "Getting location…" : coordinates ? "Capture location again" : "Allow and capture live location"} onPress={() => void captureLocation()} disabled={locationBusy || busy} />
                  {coordinates ? <Text style={styles.coordinates}>Captured: {coordinates.latitude.toFixed(6)}, {coordinates.longitude.toFixed(6)}</Text> : null}
                </View>
              ) : (
                <>
                  <Text style={styles.manualHint}>Enter the precise coordinates of the business premises, not your current phone location. You can get them from a map pin.</Text>
                  <Field label="Latitude" value={latitudeText} onChangeText={setLatitudeText} placeholder="e.g. 12.971599" keyboardType="decimal-pad" />
                  <Field label="Longitude" value={longitudeText} onChangeText={setLongitudeText} placeholder="e.g. 77.594566" keyboardType="decimal-pad" />
                </>
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.label}>Business logo (required)</Text>
              <Text style={styles.muted}>JPEG, PNG, or WebP image up to 5 MB.</Text>
              <Pressable style={styles.logoPicker} onPress={() => void chooseLogo()} accessibilityRole="button">
                {logoUri ? <Image source={{ uri: logoUri }} style={styles.logo} /> : <><Ionicons name="image-outline" size={24} color={colors.muted} /><Text style={styles.muted}>Choose business logo</Text></>}
              </Pressable>
              {logoUri ? <Pressable onPress={() => { setLogoUri(""); setLogoFile(null); }}><Text style={styles.remove}>Remove logo</Text></Pressable> : null}
            </View>

            <View style={styles.buttonWrap}>
              <Pressable accessibilityRole="button" disabled={busy || locationBusy} onPress={() => void submit()} style={[styles.submit, (busy || locationBusy) && styles.disabled]}>
                {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.submitText}>Create vendor account</Text>}
              </Pressable>
            </View>
            <Pressable onPress={() => router.replace("/login")} style={styles.footer}><Text style={styles.muted}>Already registered? <Text style={styles.link}>Sign in</Text></Text></Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </PublicGate>
  );
}

function Field(props: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: "default" | "email-address" | "phone-pad" | "decimal-pad"; autoCapitalize?: "none" | "sentences"; secureTextEntry?: boolean }) {
  const { label, ...inputProps } = props;
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput {...inputProps} style={styles.input} placeholderTextColor={colors.muted} autoCapitalize={props.autoCapitalize ?? "sentences"} autoCorrect={false} /></View>;
}

function ModeButton({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }} style={[styles.modeButton, active && styles.modeActive]}><Text style={[styles.modeText, active && styles.modeTextActive]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1 },
  content: { flexGrow: 1, maxWidth: 520, width: "100%", alignSelf: "center", paddingHorizontal: spacing.xl, gap: spacing.md },
  back: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: spacing.sm, alignSelf: "flex-start" },
  backText: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.caption, color: colors.muted },
  field: { gap: 6 },
  label: { ...typography.captionStrong, color: colors.text },
  input: { ...typography.body, height: 50, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.text, backgroundColor: colors.white },
  section: { gap: spacing.sm, marginTop: spacing.sm },
  modeRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  modeButton: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm },
  modeActive: { borderColor: colors.primary, backgroundColor: "#FFF3ED" },
  modeText: { ...typography.captionStrong, color: colors.text, textAlign: "center" },
  modeTextActive: { color: colors.primary },
  coordinates: { ...typography.captionStrong, color: colors.success },
  manualHint: { ...typography.caption, color: colors.muted, lineHeight: 19 },
  logoPicker: { minHeight: 112, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed", borderRadius: radius.md, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", gap: spacing.sm, overflow: "hidden" },
  logo: { width: 110, height: 110, resizeMode: "cover" },
  remove: { ...typography.caption, color: colors.error },
  error: { ...typography.caption, color: colors.error, backgroundColor: "#FFF1EF", padding: spacing.md, borderRadius: radius.sm },
  buttonWrap: { marginTop: spacing.md },
  submit: { minHeight: 52, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.xl },
  disabled: { opacity: 0.55 },
  submitText: { ...typography.button, color: colors.white },
  footer: { alignItems: "center", paddingVertical: spacing.md },
  link: { color: colors.primary },
});
