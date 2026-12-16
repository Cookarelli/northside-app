import { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  Keyboard,
  StyleSheet,
} from "react-native";
import { useLocalSearchParams, useNavigation } from "expo-router";
import {
  catalogInputSchema,
  entertainmentCollection,
  type CatalogInput,
} from "@northside/customer-contracts/mvp";
import { CustomerScreen as Screen } from "../../components/CustomerScreen";
import { ActionLink, Button } from "../../components/Controls";
import { Icon } from "../../components/Icon";
import { useResource } from "../../mvp/Provider";
import {
  ProductTile,
  ResourceState,
  storefrontUi as ui,
} from "../../mvp/Components";
import { CategoryPicker } from "../../mvp/CategoryPicker";
import {
  catalogCategoryLabel,
  entertainmentFilter,
  readShopPage,
  type CategoryFilter,
  type CategoryPage,
} from "../../mvp/catalog-filters";
import { catalogSearchQuery } from "../../mvp/product-title";
import { usePrivatePreview } from "../../private-preview/context";
import { useShopCheckoutEnabled } from "../../shopping/Provider";
import { storefront } from "../../theme";

const arrivals = "singles-new-arrivals";

export default function ShopScreen() {
  const {
    q,
    category: linkedCategory,
    feed: linkedFeed,
    group: linkedGroup,
  } = useLocalSearchParams<{
    q?: string | string[];
    category?: string | string[];
    feed?: string | string[];
    group?: string | string[];
  }>();
  const navigation = useNavigation<{
    setParams(params: Record<"q" | "category" | "feed" | "group", undefined>): void;
  }>();
  const privatePreview = usePrivatePreview();
  const shopCheckout = useShopCheckoutEnabled();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [category, setCategory] = useState<CategoryFilter>();
  const [after, setAfter] = useState<CategoryPage>([]);
  const [history, setHistory] = useState<CategoryPage[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [feed, setFeed] = useState<CatalogInput["feed"]>();
  const [pickerOpen, setPickerOpen] = useState(false);

  // Consume a navigation input once so manual edits and repeated links still work.
  const navigationKey = JSON.stringify([
    q,
    linkedCategory,
    linkedFeed,
    linkedGroup,
  ]);
  const [previousNavigation, setPreviousNavigation] = useState<string>();
  if (navigationKey !== previousNavigation) {
    setPreviousNavigation(navigationKey);
    const parsed = catalogInputSchema.safeParse({
      q: q === "" ? undefined : q,
      category: linkedCategory === "" ? undefined : linkedCategory,
      feed: linkedFeed,
    });
    if (
      parsed.success &&
      (linkedGroup === entertainmentCollection ||
        q !== undefined ||
        linkedCategory !== undefined ||
        linkedFeed !== undefined)
    ) {
      const value = parsed.data.category;
      setQuery(parsed.data.q ?? "");
      setSubmitted(parsed.data.q ?? "");
      setCategory(
        value
          ? { label: catalogCategoryLabel(value), values: [value] }
          : linkedGroup === entertainmentCollection
            ? entertainmentFilter
            : undefined,
      );
      setPickerOpen(false);
      updateFeed(parsed.data.feed);
      resetPage();
    }
  }
  useEffect(() => {
    if (
      q === undefined &&
      linkedCategory === undefined &&
      linkedFeed === undefined &&
      linkedGroup === undefined
    )
      return;
    navigation.setParams({
      q: undefined,
      category: undefined,
      feed: undefined,
      group: undefined,
    });
  }, [q, linkedCategory, linkedFeed, linkedGroup, navigation]);

  const input = { q: catalogSearchQuery(submitted) || undefined, feed };
  const values = category?.values ?? [];
  const resource = useResource(
    (api, signal) => readShopPage(api, input, values, after, signal),
    JSON.stringify([input, values, after]),
  );
  const [categoryResponse, setCategoryResponse] = useState(resource.data);
  if (resource.data && resource.data !== categoryResponse) {
    setCategoryResponse(resource.data);
    setCategories(
      feed
        ? [...new Set([...categories, ...resource.data.categories])]
        : resource.data.categories,
    );
  }

  function resetPage() {
    setAfter([]);
    setHistory([]);
  }

  function updateFeed(next: CatalogInput["feed"]) {
    if (feed !== next) setCategories([]);
    setFeed(next);
  }

  function search() {
    Keyboard.dismiss();
    const term = query.trim();
    if (term === submitted && !after.length) resource.reload();
    setSubmitted(term);
    resetPage();
  }

  function selectCategory(option?: CategoryFilter) {
    setCategory(option);
    setSubmitted(query.trim());
    setPickerOpen(false);
    resetPage();
  }

  function toggleFeed() {
    Keyboard.dismiss();
    updateFeed(feed ? undefined : arrivals);
    setSubmitted(query.trim());
    setCategory(undefined);
    resetPage();
  }

  function clearSearch() {
    Keyboard.dismiss();
    setQuery("");
    setSubmitted("");
    setCategory(undefined);
    resetPage();
  }

  const page = resource.status === "ready" ? resource.data : undefined;
  const hasNext = page?.next.some((cursor) => cursor !== null);
  const hasFilters = Boolean(query || category || submitted);
  return (
    <Screen
      eyebrow=""
      title="Shop"
      introSize="minimal"
      contentStyle={styles.content}
    >
      {shopCheckout && (
        <ActionLink
          appearance="storefront"
          href="/shop-cart"
          label="View cart"
          secondary
        />
      )}
      <View style={styles.controls}>
        <View style={styles.searchField}>
          <Icon name="search" color={storefront.colors.accent} size={21} />
          <TextInput
            accessibilityLabel="Search cards and boxes"
            placeholder="Search cards and boxes"
            placeholderTextColor={storefront.colors.body}
            value={query}
            onChangeText={setQuery}
            maxLength={100}
            returnKeyType="search"
            onSubmitEditing={search}
            style={styles.searchInput}
            autoCorrect={false}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search catalog"
            onPress={search}
            style={styles.searchButton}
          >
            <Text style={styles.searchLabel}>Search</Text>
          </Pressable>
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: pickerOpen }}
            onPress={() => {
              Keyboard.dismiss();
              setPickerOpen(true);
            }}
            style={styles.pickerButton}
          >
            <Text style={[ui.label, styles.pickerLabel]}>
              {category?.label ?? "All categories"}
            </Text>
            <View style={styles.chevron} accessible={false} />
          </Pressable>
          {!privatePreview && (
            <Pressable
              accessibilityRole="button"
              onPress={toggleFeed}
              style={styles.feedButton}
            >
              <Text style={styles.feedLabel}>
                {feed ? "All merchandise" : "Singles · New Arrivals"}
              </Text>
              <Icon name="arrow" size={16} color={storefront.colors.accent} />
            </Pressable>
          )}
        </View>
        {feed && <Text style={ui.label}>Singles · New Arrivals</Text>}
        {hasFilters && page?.products.length !== 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={clearSearch}
            style={styles.clearButton}
          >
            <Text style={styles.feedLabel}>Clear search</Text>
          </Pressable>
        )}
      </View>
      {pickerOpen && (
        <CategoryPicker
          values={categories}
          selected={category}
          onSelect={selectCategory}
          onClose={() => setPickerOpen(false)}
        />
      )}
      <ResourceState
        appearance="storefront"
        resource={resource}
        title={feed ? "Singles arrivals" : "Catalog"}
      />
      {page && (
        <>
          {!page.products.length && (
            <View style={styles.empty}>
              <Text accessibilityRole="header" style={ui.label}>
                {hasNext ? "No matches on this page" : "No results"}
              </Text>
              {!hasNext && (
                <Text style={ui.copy}>Try a different search or category.</Text>
              )}
              {hasFilters && (
                <Button
                  appearance="storefront"
                  secondary
                  label="Reset filters"
                  onPress={clearSearch}
                />
              )}
            </View>
          )}
          <View style={ui.list}>
            {page.products.map((product) => (
              <ProductTile
                appearance="storefront"
                key={product.id}
                product={product}
              />
            ))}
          </View>
          {hasNext && (
            <Button
              appearance="storefront"
              label="Next products"
              onPress={() => {
                setHistory((values) => [...values, after]);
                setAfter(page.next);
              }}
            />
          )}
          {!!history.length && (
            <Button
              appearance="storefront"
              label="Previous products"
              onPress={() => {
                setAfter(history[history.length - 1]);
                setHistory(history.slice(0, -1));
              }}
            />
          )}
          <Button
            appearance="storefront"
            secondary
            label="Refresh catalog"
            onPress={resource.reload}
          />
          <Text style={ui.copy}>
            {page.kind === "private-catalog"
              ? "This selection is for browsing. Catalog prices may change before release."
              : "Online availability does not confirm shelf stock or reserve an item. Purchasing is not enabled."}
          </Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14 },
  controls: { gap: 8 },
  searchField: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 12,
    paddingRight: 4,
    paddingVertical: 4,
    borderRadius: storefront.radius.button,
    borderWidth: 1,
    borderColor: storefront.colors.accent,
    backgroundColor: storefront.colors.field,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 8,
    fontSize: 16,
    color: storefront.colors.ink,
    fontFamily: storefront.fontFamily,
  },
  searchButton: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: storefront.radius.button - 2,
    backgroundColor: storefront.colors.actionFill,
  },
  searchLabel: {
    color: storefront.colors.white,
    fontSize: 14,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    alignItems: "center",
  },
  pickerButton: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: storefront.colors.inverseBorder,
    borderRadius: storefront.radius.button,
  },
  pickerLabel: { flexShrink: 1, flexGrow: 1, fontSize: 14, lineHeight: 20 },
  chevron: {
    width: 7,
    height: 7,
    marginRight: 2,
    marginTop: -3,
    borderRightWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: storefront.colors.ink,
    transform: [{ rotate: "45deg" }],
  },
  feedButton: {
    minHeight: 44,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingHorizontal: 4,
    maxWidth: "100%",
  },
  feedLabel: {
    flexShrink: 1,
    color: storefront.colors.accent,
    fontSize: 14,
    fontWeight: "700",
  },
  clearButton: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  empty: {
    gap: 8,
    padding: 14,
    backgroundColor: storefront.colors.surface,
    borderRadius: storefront.radius.button,
  },
});
