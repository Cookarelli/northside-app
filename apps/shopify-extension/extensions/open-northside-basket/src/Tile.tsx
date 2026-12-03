/** @jsxImportSource preact */
import "@shopify/ui-extensions/preact";
import {render} from "preact";
import type {Api} from "@shopify/ui-extensions/pos.home.tile.render";
declare const shopify:Api;
export default function mount(){
  render(<s-tile heading="Open Northside Basket" subheading="Scan an unpaid basket" onClick={()=>shopify.action.presentModal()} />,document.body);
}
