const messages: Record<string, string> = {
  unsupported_qr:
    "This QR is not a verified Northside product label. Use the box barcode or ask an associate.",
  ambiguous_scan:
    "This code matches more than one variant. Ask an associate to verify the label.",
  storage_unavailable:
    "Secure cart storage is unavailable. No new change was sent. Try again when your device is unlocked.",
  cart_reconciliation_pending:
    "A previous cart change is still being checked. Wait 90 seconds, then refresh. Do not add it again yet.",
  checkout_disabled:
    "Counter handoff is unavailable. Your items are unpaid and stock is not reserved.",
  not_configured: "In-store shopping is not connected yet. Ask an associate.",
  not_found:
    "We couldn’t find an approved item for this code. Try again or ask an associate.",
  invalid_request: "Use the product barcode or a Northside product QR code.",
  invalid_response:
    "This item could not be verified safely. Try again or ask an associate.",
  offline: "Connection lost. Refresh your list before retrying a change.",
  timeout:
    "The store took too long to respond. Refresh your list before retrying a change.",
  shopping_session_expired: "This shopping session ended. Start a new list.",
  session_expired: "Your session ended. Start a new list or sign in again.",
  reauthentication_required:
    "Please finish signing in before changing your list.",
  cart_owner_mismatch:
    "This list belongs to another customer session. Start a new list.",
  cart_mode_mismatch:
    "This list cannot be used in the current store connection. Start a new list.",
  cart_changed_reload:
    "Your list changed. Refresh it before making another change.",
  cancel_handoff_before_editing:
    "Cancel the counter handoff before changing your items.",
  scanned_variant_mismatch: "The scanned variant changed. Scan the item again.",
  missing_or_unverified_variant:
    "This variant is not verified for in-store shopping. Ask an associate.",
  quantity_unavailable:
    "That quantity is not available. Refresh your list, then adjust or remove the item.",
  scan_price_changed_review_required:
    "The price changed. Refresh your list, remove the item and scan it again to review the new price.",
  refresh_required:
    "This product information expired. Scan it again before adding.",
  invalid_quantity: "Choose a quantity between 1 and 99, or remove the item.",
  cart_line_limit:
    "Your list has reached its item limit. Ask an associate for help.",
  cart_line_not_found:
    "This item is no longer on your list. Refresh to continue.",
  cart_empty: "Add an item before preparing a counter handoff.",
  handoff_expired_cancel_and_retry:
    "The counter code expired. Cancel the handoff to prepare a new code.",
  handoff_already_claimed:
    "The register has opened this basket. Ask the cashier to finish or reconcile the import before starting another cart.",
  handoff_already_imported:
    "Your basket was imported to the register. Payment is still handled by the cashier. You can start a new cart.",
  counter_payment_complete:
    "The register has marked this order paid. Start a new cart to keep shopping.",
  permission_denied: "Camera access is off. You can enter a code instead.",
  camera_unavailable:
    "The camera couldn’t open. Enter a code or try the camera again.",
};
export const shoppingMessage = (code?: string) =>
  messages[code ?? ""] ??
  "This change could not be confirmed. Refresh your list or ask an associate.";

const shopMessages: Record<string, string> = {
  unauthorized: "Sign in to use Shop checkout.",
  reauthentication_required: "Finish signing in to change your cart.",
  storage_unavailable:
    "Secure cart storage is unavailable. Unlock your device and refresh your cart.",
  checkout_disabled: "Shop checkout is unavailable for this cart.",
  not_configured: "Shop checkout is unavailable in this session.",
  quantity_unavailable:
    "An item or quantity is no longer available. Refresh your cart, then adjust or remove it.",
  missing_or_unverified_variant:
    "This item is no longer available to buy in Shop.",
  scan_price_changed_review_required:
    "The price changed. Refresh to review the current price.",
  cart_changed_reload:
    "Your cart changed. Refresh it before making another change.",
  refresh_required: "Refresh your cart for current prices and availability.",
  cart_reconciliation_pending:
    "Your cart is still being checked. Refresh before making another change.",
  cart_empty: "Add an item to your cart before checkout.",
  shopping_session_expired: "This cart session ended. Start a new cart.",
};
export const shopCartMessage = (code?: string) =>
  shopMessages[code ?? ""] ??
  "We couldn’t confirm the change. Refresh your cart before trying again.";
