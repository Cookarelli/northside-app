/** @jsxImportSource preact */
import "@shopify/ui-extensions/preact";
import type {Api} from "@shopify/ui-extensions/pos.home.modal.render";
import {render} from "preact";
import {useEffect,useRef,useState} from "preact/hooks";
import {parseHandoff} from "../../../src/bridge";
declare const shopify:Api;
const handoffOrigin="https://northside-customer-pilot-git-in-a7ee5f-steves-projects-e37a4ef4.vercel.app";
const cashierOrigin = "https://northside-customer-pilot-native-api-steves-projects-e37a4ef4.vercel.app";
type Line={variantId:number;title:string;variant:string;originalTitle:string;originalVariant:string;quantity:number;originalCents:number;cents:number;available:number;canImport:boolean};
type Review={version:number;customer:number|null;digest:string;lines:Line[]};
const money=(c:number)=>"$"+(c/100).toFixed(2);
function identity(){
  const session=shopify.session;
  return {device:session.deviceId,location:session.currentSession.locationId,staff:session.staffMember.value?.id};
}
function registerMatches(customer:number|null){
  const cart=shopify.cart.current.value;
  if(cart.editable===false || cart.properties?._northside_basket) throw Error("Use a new editable cart for this handoff.");
  const current=cart.customer?.id ?? null;
  if(current!==customer && (current!==null || cart.lineItems.length>0))
    throw Error("The register cart belongs to a different shopper. Save it and open a fresh cart.");
}
async function request(action:string,reference:string,actor:ReturnType<typeof identity>,digest?:string){
  const token=await shopify.session.getSessionToken();
  if(!token || !actor.staff || JSON.stringify(actor)!==JSON.stringify(identity())) throw Error("Sign in again on this register.");
  const response=await fetch(cashierOrigin+"/api/pos/basket",{method:"POST",redirect:"error",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({...actor,action,reference:action==="register"?undefined:reference,digest})});
  if(!response.ok) {
    const error=await response.json().catch(()=>({}));
    throw Error(String(error.error ?? "Basket lookup failed").replaceAll("_"," "));
  }
  return response.json();
}
function Basket(){
  const [code,setCode]=useState("");
  const [review,setReview]=useState<Review>();
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const generation=useRef(0);
  const opened=useRef("");
  const scan=useRef<(code:string)=>void>(()=>{});
  const snapshot=()=>JSON.stringify(shopify.cart.current.value);
  async function run(value:string,importing:boolean){
    if(lock.current)return;
    lock.current=true;
    setBusy(true);
    setNotice("");
    const epoch=generation.current;
    const actor=identity();
    const assertSame=()=>{
      if(epoch!==generation.current || JSON.stringify(actor)!==JSON.stringify(identity())) throw Error("Register session changed.");
    };
    let claimed=false;
    try{
      const ref=parseHandoff(value,handoffOrigin);
      if(!importing){
        setReview(undefined);
        const checked:Review=await request("review",ref,actor);
        assertSame();
        registerMatches(checked.customer);
        opened.current=snapshot();
        setReview(checked);
      } else if(review){
        registerMatches(review.customer);
        if(snapshot()!==opened.current)throw Error("Register cart changed. Look up this basket again.");
        claimed=true;
        const checked:Review=await request("claim",ref,actor,review.digest);
        assertSame();
        if(checked.digest!==review.digest || snapshot()!==opened.current)throw Error("Cart or basket changed.");
        const marker=checked.digest;
        await shopify.cart.addCartProperties({_northside_basket:marker});
        const guard=()=>{
          assertSame();
          const cart=shopify.cart.current.value;
          if(cart.properties?._northside_basket!==marker || cart.editable===false)throw Error("Register cart changed.");
          return cart.customer?.id ?? null;
        };
        const before=guard();
        if(checked.customer && !before)await shopify.cart.setCustomer({id:checked.customer});
        for(const line of checked.lines){
          if(guard()!==checked.customer)throw Error("Register customer changed.");
          const uuid=await shopify.cart.addLineItem(line.variantId,line.quantity,{properties:{_northside_basket:marker}});
          if(!uuid)throw Error("POS declined a line.");
        }
        if(guard()!==checked.customer)throw Error("Register customer changed.");
        await request("ack",ref,actor,checked.digest);
        setNotice("Basket imported. Review the register cart before taking payment.");
        setCode("");
        setReview(undefined);
      }
    }catch(error){
      setReview(undefined);
      setNotice((error instanceof Error?error.message:"Basket unavailable.")+(claimed?" Check the register cart before doing anything else. An interrupted import requires reconciliation.":""));
    }finally{lock.current=false;setBusy(false);}
  }
  async function checkRegister(){
    if(lock.current)return;
    lock.current=true;
    setBusy(true);
    setReview(undefined);
    try {
      const actor=identity();
      const details=await request("register","",actor);
      if(JSON.stringify(actor)!==JSON.stringify(identity()))throw Error("Register session changed.");
      setNotice((details.authorized?"Ready for QA. ":"Awaiting QA approval. ")+
        "Device "+details.device+" · Location "+details.location+" · Staff "+details.staff+" · Shopify user "+details.subject);
    } catch(error) {
      setNotice(error instanceof Error?error.message:"Could not check this register.");
    } finally {lock.current=false;setBusy(false);}
  }
  scan.current=(value)=>{if(!lock.current){setCode(value);shopify.scanner.hideCameraScanner();void run(value,false);}};
  useEffect(()=>{
    const current=shopify.scanner.scannerData.current;
    let active=false;
    const stop=current.subscribe(event=>{if(active && event.data)scan.current(event.data);});
    active=true;
    const staff=shopify.session.staffMember.subscribe(()=>{generation.current++;setReview(undefined);});
    return ()=>{active=false;generation.current++;staff();stop();shopify.scanner.hideCameraScanner();};
  },[]);
  return <s-page heading="Open Northside Basket"><s-scroll-box><s-stack direction="block">
    <s-button disabled={busy} onClick={()=>void checkRegister()}>Check QA register</s-button>
    <s-button disabled={busy} onClick={()=>shopify.scanner.showCameraScanner()}>Scan basket barcode with camera</s-button>
    <s-text-field label="Basket barcode number" value={code} disabled={busy} onInput={e=>{setCode(e.currentTarget.value ?? "");setReview(undefined);}} />
    <s-button disabled={busy || !code} onClick={()=>void run(code,false)}>Look up basket</s-button>
    {review && <><s-text>{review.customer?"Shopify customer "+review.customer:"Guest basket"}</s-text>
    {review.lines.map(l=><s-stack key={l.variantId} direction="block"><s-text>{l.title} · {l.variant} × {l.quantity} · {money(l.cents)} each</s-text>
    {(l.originalTitle!==l.title || l.originalVariant!==l.variant) && <s-text>Basket label: {l.originalTitle} · {l.originalVariant}</s-text>}
    {l.originalCents!==l.cents && <s-text>Basket price was {money(l.originalCents)} each.</s-text>}
    <s-text>{l.canImport?l.available+" available at this location":"Unavailable for this quantity at this location"}</s-text></s-stack>)}
    <s-button disabled={busy || !review.lines.every(l=>l.canImport)} onClick={()=>void run(code,true)}>Import unpaid basket</s-button></>}
    {notice && <s-text>{notice}</s-text>}
  </s-stack></s-scroll-box></s-page>;
}
export default function mount(){render(<Basket/>,document.body);}
