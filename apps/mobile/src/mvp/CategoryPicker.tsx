import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { categoryGroups, type CategoryFilter } from "./catalog-filters";
import { storefront } from "../theme";
import { storefrontUi as ui } from "./Components";
import { Icon } from "../components/Icon";

export function CategoryPicker({
  values,
  selected,
  onSelect,
  onClose,
}: {
  values: string[];
  selected?: CategoryFilter;
  onSelect: (option?: CategoryFilter) => void;
  onClose: () => void;
}) {
  const [groupLabel, setGroupLabel] = useState<string>();
  const { groups, options } = categoryGroups(values);
  const group = groups.find((entry) => entry.label === groupLabel);

  return (
    <Modal transparent visible animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <SafeAreaView edges={["bottom", "left", "right"]} style={styles.sheet}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <View style={styles.header}>
              {group && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Back to all categories"
                  onPress={() => setGroupLabel(undefined)}
                  style={styles.headerButton}
                >
                  <View style={styles.backIcon}>
                    <Icon
                      name="arrow"
                      size={19}
                      color={storefront.colors.accent}
                    />
                  </View>
                </Pressable>
              )}
              <Text accessibilityRole="header" style={styles.heading}>
                {group?.label ?? "Categories"}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={onClose}
                style={styles.headerButton}
              >
                <Text style={styles.actionText}>Done</Text>
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              bounces={false}
              style={styles.options}
            >
              {!group && (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: !selected }}
                  style={styles.row}
                  onPress={() => onSelect()}
                >
                  <Text style={[ui.label, styles.option]}>All categories</Text>
                  {!selected && (
                    <Text accessible={false} style={styles.actionText}>
                      ✓
                    </Text>
                  )}
                </Pressable>
              )}
              {!group &&
                groups.map((entry) => (
                  <Pressable
                    key={entry.label}
                    accessibilityRole="button"
                    style={styles.row}
                    onPress={() => setGroupLabel(entry.label)}
                  >
                    <Text style={[ui.label, styles.option]}>{entry.label}</Text>
                    <Icon
                      name="arrow"
                      size={17}
                      color={storefront.colors.accent}
                    />
                  </Pressable>
                ))}
              {(group?.options ?? options).map((option) => {
                const checked = selected?.label === option.label;
                return (
                  <Pressable
                    key={option.label}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    style={styles.row}
                    onPress={() => onSelect(option)}
                  >
                    <Text style={[ui.label, styles.option]}>
                      {group && option.label.startsWith(`${group.label} `)
                        ? option.label.slice(group.label.length + 1)
                        : option.label}
                    </Text>
                    {checked && (
                      <Text accessible={false} style={styles.actionText}>
                        ✓
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(7,21,38,0.55)",
  },
  sheet: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 720,
    maxHeight: "78%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: storefront.colors.surface,
    overflow: "hidden",
  },
  dialog: { flexShrink: 1, paddingHorizontal: 24, paddingBottom: 12 },
  header: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    marginTop: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: storefront.colors.border,
  },
  heading: {
    flex: 1,
    color: storefront.colors.ink,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700",
  },
  headerButton: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  backIcon: { transform: [{ rotate: "180deg" }] },
  actionText: {
    color: storefront.colors.accent,
    fontSize: 16,
    fontWeight: "700",
  },
  options: { flexGrow: 0, flexShrink: 1 },
  row: {
    minHeight: 49,
    paddingVertical: 10,
    paddingHorizontal: 8,
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: storefront.colors.border,
  },
  option: { flex: 1 },
});
