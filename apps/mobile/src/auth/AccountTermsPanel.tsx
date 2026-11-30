import { useState } from "react";
import Constants from "expo-constants";
import { openBrowserAsync } from "expo-web-browser";
import { Pressable, StyleSheet, Text } from "react-native";
import {
  accountTermDocumentSchema,
  type AccountTerms,
} from "@northside/customer-contracts/mvp";
import { apiOrigin } from "../../config/app";
import { Button, Card } from "../components/Controls";
import { storefrontUi as ui } from "../mvp/Components";
import { useCustomerAuth } from "./Provider";
import { storefront } from "../theme";
import { isInternalWalletQa } from "../guest-release";

const labels = {
  general: "General account terms",
  grading: "Grading service terms",
  consignment: "Consignment service terms",
} as const;

function approvedPdf(value: string) {
  const mobile = Constants.expoConfig?.extra?.mobile;
  const internalWalletQa = isInternalWalletQa();
  try {
    const origin = apiOrigin(
      internalWalletQa ? mobile?.authApiOrigin : mobile?.apiOrigin,
      internalWalletQa ? "preview" : (mobile?.variant ?? "production"),
    );
    const path = accountTermDocumentSchema.shape.pdfUrl.safeParse(value);
    return origin && path.success ? new URL(path.data, origin).href : null;
  } catch {
    return null;
  }
}

function Document({ doc }: { doc: AccountTerms["documents"][number] }) {
  const [expanded, setExpanded] = useState(false),
    [failed, setFailed] = useState(false);
  const url = approvedPdf(doc.pdfUrl);
  return (
    <Card appearance="storefront">
      <Text accessibilityRole="header" style={ui.label}>
        {doc.title}
      </Text>
      <Text style={ui.copy}>Version {doc.version}</Text>
      {url && (
        <Pressable
          accessibilityRole="link"
          accessibilityHint="Opens the published PDF in the browser"
          style={styles.linkTarget}
          onPress={() => {
            setFailed(false);
            void openBrowserAsync(url).catch(() => setFailed(true));
          }}
        >
          <Text style={styles.link}>Open {labels[doc.kind]} (PDF)</Text>
        </Pressable>
      )}
      {failed && (
        <Text accessibilityRole="alert" style={ui.copy}>
          The PDF could not be opened. You can read the terms here.
        </Text>
      )}
      <Button
        appearance="storefront"
        secondary
        label={
          expanded
            ? `Hide ${labels[doc.kind]} text`
            : `Read ${labels[doc.kind]} text`
        }
        onPress={() => setExpanded(!expanded)}
      />
      {expanded && (
        <Text selectable style={ui.copy}>
          {doc.body}
        </Text>
      )}
    </Card>
  );
}

export function AccountTermsPanel({ onAccepted }: { onAccepted?: () => void }) {
  const { state, controller } = useCustomerAuth();
  const terms = state.accountTerms;
  const packageKey = terms?.documents.map(({ id }) => id).join(":") ?? "";
  const [confirmedPackage, setConfirmedPackage] = useState("");
  const confirmed = Boolean(packageKey && confirmedPackage === packageKey);
  const allow = terms?.status === "required";
  const versions = terms?.documents.reduce<
    Partial<Record<keyof typeof labels, string>>
  >((ids, { id, kind }) => ({ ...ids, [kind]: id }), {});
  return (
    <>
      <Card appearance="storefront">
        <Text accessibilityRole="header" style={ui.heading}>
          Account terms
        </Text>
        {allow ? (
          <Text style={ui.copy}>
            Review the current terms and confirm your acceptance to continue to
            your account, cards and wallet.
          </Text>
        ) : terms?.status === "accepted" ? (
          <Text style={ui.copy}>
            Current versions accepted
            {terms.acceptedAt
              ? ` on ${new Intl.DateTimeFormat("en-US", {
                  dateStyle: "medium",
                  timeZone: "America/Chicago",
                }).format(new Date(terms.acceptedAt))}`
              : ""}
            .
          </Text>
        ) : (
          <Text accessibilityRole="alert" style={ui.copy}>
            {state.busy
              ? "Checking the current terms…"
              : terms?.missing.length
                ? `Northside needs to make these terms available before you can continue. ${terms.missing.map((kind) => labels[kind]).join(", ")}.`
                : "You’re signed in. Account terms are temporarily unavailable. Select Refresh account terms to try again."}
          </Text>
        )}
        {state.message === "account_terms_changed" && (
          <Text accessibilityRole="alert" style={ui.copy}>
            The terms changed. Review the current versions before accepting.
          </Text>
        )}
      </Card>
      {terms?.documents.map((doc) => (
        <Document key={doc.id} doc={doc} />
      ))}
      {allow &&
        versions?.general &&
        versions.grading &&
        versions.consignment && (
          <Card appearance="storefront">
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel="I have read and accept all three current account terms"
              accessibilityState={{ checked: confirmed, disabled: state.busy }}
              disabled={state.busy}
              style={styles.checkbox}
              onPress={() => setConfirmedPackage(confirmed ? "" : packageKey)}
            >
              <Text style={ui.copy}>
                {confirmed ? "☑" : "☐"} I have read and accept all three current
                account terms.
              </Text>
            </Pressable>
            <Button
              appearance="storefront"
              disabled={!confirmed || state.busy}
              label={state.busy ? "Saving acceptance…" : "Accept and continue"}
              onPress={() => {
                const { general, grading, consignment } = versions;
                if (!confirmed || !general || !grading || !consignment) return;
                setConfirmedPackage("");
                void controller
                  .acceptAccountTerms({
                    accepted: true,
                    versions: { general, grading, consignment },
                  })
                  .then((accepted) => {
                    if (accepted) onAccepted?.();
                  });
              }}
            />
          </Card>
        )}
      {!allow && terms?.status !== "accepted" && (
        <Button
          appearance="storefront"
          secondary
          disabled={state.busy}
          label="Refresh account terms"
          onPress={() => {
            void controller.load();
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  checkbox: { paddingVertical: 10 },
  linkTarget: { minHeight: 44, justifyContent: "center" },
  link: {
    ...ui.copy,
    color: storefront.colors.accent,
    textDecorationLine: "underline",
    fontWeight: "600",
  },
});
