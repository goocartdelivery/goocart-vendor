import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { ScreenHeader } from "@/components/ScreenHeader";
import { PrimaryButton } from "@/components/PrimaryButton";
import { RequireVendor } from "@/components/AuthGates";
import { EmptyState } from "@/components/EmptyState";
import { DishImageField } from "@/components/DishImageField";
import { colors, radius, spacing, typography } from "@/theme";
import { useVendorStore } from "@/store/useVendorStore";

export default function EditMenuItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useVendorStore((s) => s.menu.find((i) => i.id === id));
  const updateMenuItem = useVendorStore((s) => s.updateMenuItem);
  const deleteMenuItem = useVendorStore((s) => s.deleteMenuItem);

  const [name, setName] = useState(item?.name ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [veg, setVeg] = useState(item?.veg ?? true);
  const [available, setAvailable] = useState(item?.available ?? true);
  const [imageUrl, setImageUrl] = useState<string | null>(item?.imageUrl ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!item || !id) {
    return (
      <RequireVendor>
        <SafeAreaView style={styles.safe} edges={["top"]}>
          <ScreenHeader title="Edit dish" />
          <EmptyState icon="alert" title="Item not found" copy="This dish may have been removed." />
        </SafeAreaView>
      </RequireVendor>
    );
  }

  const submit = async () => {
    setError("");
    const priceValue = Number(price);
    if (name.trim().length < 2) return setError("Enter a dish name.");
    if (!Number.isFinite(priceValue) || priceValue <= 0) return setError("Enter a valid price.");

    setBusy(true);
    try {
      await updateMenuItem(id, { name: name.trim(), description: description.trim(), price: priceValue, veg, available, imageUrl });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save changes");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    setError("");
    setBusy(true);
    try {
      await deleteMenuItem(id);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not remove this item");
      setConfirmDelete(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <RequireVendor>
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScreenHeader title="Edit dish" subtitle={item.name} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <DishImageField value={imageUrl} onChange={setImageUrl} />
            <Field label="Dish name" value={name} onChangeText={setName} />
            <Field label="Description" value={description} onChangeText={setDescription} multiline />
            <Field label="Price (₹)" value={price} onChangeText={setPrice} keyboardType="numeric" />

            <View style={styles.switchRow}>
              <Text style={typography.captionStrong}>Vegetarian</Text>
              <Switch
                value={veg}
                onValueChange={setVeg}
                trackColor={{ false: colors.border, true: colors.successMuted }}
                thumbColor={veg ? colors.success : colors.surface}
              />
            </View>

            <View style={styles.switchRow}>
              <Text style={typography.captionStrong}>Available</Text>
              <Switch
                value={available}
                onValueChange={setAvailable}
                trackColor={{ false: colors.border, true: colors.successMuted }}
                thumbColor={available ? colors.success : colors.surface}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}
            <PrimaryButton label={busy ? "Saving…" : "Save changes"} onPress={() => void submit()} disabled={busy} />
            {confirmDelete ? (
              <View style={styles.deleteConfirm}>
                <Text style={styles.error}>Delete “{item.name}”? This permanently removes it from your menu.</Text>
                <View style={styles.deleteActions}>
                  <Pressable onPress={() => setConfirmDelete(false)} disabled={busy} style={styles.cancelDelete}><Text style={typography.captionStrong}>Keep item</Text></Pressable>
                  <Pressable onPress={() => void remove()} disabled={busy} style={styles.confirmDelete}><Text style={[typography.captionStrong, { color: colors.white }]}>{busy ? "Deleting…" : "Delete permanently"}</Text></Pressable>
                </View>
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => setConfirmDelete(true)} disabled={busy} style={styles.deleteButton}>
                <Text style={[typography.captionStrong, { color: colors.error }]}>Delete dish</Text>
              </Pressable>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </RequireVendor>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={typography.captionStrong}>{label}</Text>
      <TextInput style={[styles.input, props.multiline && styles.multiline]} placeholderTextColor={colors.muted} {...props} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.xl, gap: spacing.lg },
  field: { gap: 6 },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    ...typography.body,
  },
  multiline: { height: 90, paddingTop: spacing.sm, textAlignVertical: "top" },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  error: { ...typography.caption, color: colors.error },
  deleteButton: { minHeight: 48, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.error, borderRadius: radius.md },
  deleteConfirm: { padding: spacing.md, borderRadius: radius.md, backgroundColor: "#FFF1EF", gap: spacing.md },
  deleteActions: { flexDirection: "row", gap: spacing.sm },
  cancelDelete: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.surface },
  confirmDelete: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.error },
});
